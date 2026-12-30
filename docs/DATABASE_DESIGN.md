# UNIMATE PostgreSQL 데이터 모델 (v0.7.0)

## Working Summary

v0.6.2까지 SQLite의 accounts.state JSON으로 저장하던 기능 데이터를 PostgreSQL의 개별 레코드로 정규화했다. **v0.7.0은 실행·검증된 SQL 기반과 서버 전용 데이터 접근 계층이며, 현재 웹 화면과 기존 로컬 API는 계속 SQLite를 사용한다.** 실제 사용자 데이터를 변경하거나 운영 DB를 배포하지 않았다.

## SQL 구성

- 엔진: PostgreSQL 17 이상. 설치/이전 절차는 [POSTGRESQL_SETUP.md](POSTGRESQL_SETUP.md).
- 초기 SQL: `db/migrations/001_initial.sql`; 적용 이력 및 SHA-256 체크섬: `unimate.schema_migrations`.
- 17개 테이블(기능 및 운영 메타데이터 포함), 3개 집계 뷰, 계정별 RLS 11개 테이블, 인덱스 및 레코드별 revision 트리거.
- `server/db/repository.mjs`: SQL 파라미터 바인딩과 명시적 테이블/필드 목록을 이용한 데이터 접근 함수.
- `server/db/import-sqlite.mjs`: 읽기 전용 SQLite → PostgreSQL 전체 트랜잭션 이전 및 원본/복원 데이터 일치 확인.
- `server/db/backup.mjs`: SQLite 온라인 스냅샷 백업 및 무결성 검사.

| 테이블 | 핵심 관계 | 용도 |
| --- | --- | --- |
| users | id UUID PK, email UNIQUE, salt/hash, legacy_revision | 인증 계정, 기존 scrypt 해시/ID 보존 |
| sessions | token_hash PK, user_id FK | 서버 세션, 만료·폐기 |
| universities | id UUID PK, 출처/확인 시각 | 검증된 공용 학교 목록용 |
| departments | university_id FK, id UUID PK | 학교별 학과 목록용 |
| study_contexts | (user_id,id) PK, school/department/grade | 학교·학과·학년별 학습 범위 |
| campus_contexts | (user_id,id) PK, school/area | 캠퍼스별 식사/지출 범위 |
| user_profiles | user_id PK, 복합 context FK, revision | 사용자 설정, 현재 학습·캠퍼스 범위, 예산 |
| events | (user_id,id) PK, study_context FK, revision | 수업·개인 일정·과제 마감 |
| notes | (user_id,id) PK, study_context FK, revision | 강의 원문, 요약, 생성 출처 |
| study_cards | (user_id,note_id,id) PK, note FK, position | 질문·정답·근거·순서 |
| quiz_attempts | (user_id,id) PK, study_context FK | 복습 점수·XP·콤보 |
| meals | (user_id,id) PK, campus_context FK, revision | 개인이 등록한 메뉴, 가격·장소·주소 |
| favorites | (user_id,meal_id) PK/FK | 찜한 메뉴 |
| expenses | (user_id,id) PK, campus_context FK, revision | 식비, 지출 날짜 |
| ai_request_metrics | (user_id,id) PK | 제공자·모델·상태·지연·토큰 수 (본문/키 없음) |
| import_runs | id UUID PK, source_digest UNIQUE | 이전 실행 이력·레코드 수 |
| schema_migrations | name PK, checksum | 실행한 버전 이력 |

### 관계 구조

```mermaid
erDiagram
    users ||--o{ sessions : authenticates
    users ||--o| user_profiles : owns
    users ||--o{ study_contexts : owns
    users ||--o{ campus_contexts : owns
    users ||--o{ ai_request_metrics : owns
    universities ||--o{ departments : contains
    universities o|--o{ study_contexts : optional_catalog
    departments o|--o{ study_contexts : optional_catalog
    universities o|--o{ campus_contexts : optional_catalog
    study_contexts o|--o| user_profiles : selected_study
    campus_contexts o|--o| user_profiles : selected_campus
    study_contexts ||--o{ notes : groups
    study_contexts ||--o{ events : groups
    study_contexts ||--o{ quiz_attempts : groups
    notes ||--o{ study_cards : contains
    campus_contexts ||--o{ meals : groups
    campus_contexts ||--o{ expenses : groups
    meals ||--o| favorites : bookmarked
```

계정 및 컨텍스트는 UUID, 기존 UI 기능의 문자열 ID는 손실 없이 유지한다. 모든 개인 기록의 참조는 소유자 ID를 결합한다. 공용 학교/학과 카탈로그는 빈 상태이며 개인 입력이 공용 정보로 자동 승격되지 않는다. 실시간 식당·학식·학교 공식 학사 데이터는 별도 출처 연동이 필요하다.

### 제약 및 집계

- 중복 이메일, 타 계정 컨텍스트·노트·식사 참조, 음수 금액, 날짜와 요일 불일치, 잘못된 복습 점수는 DB가 거부한다.
- 일정 날짜/마감일은 date, 수업 시각은 time, 학습 및 운영 시각은 timestamptz. 요일은 월=0~일=6, 금액은 원 단위 정수.
- notes와 study_cards는 하나의 트랜잭션에서 저장한다. 노트 삭제 시 카드를, 메뉴 삭제 시 찜을 함께 삭제한다.
- 개별 레코드 revision으로 오래된 저장/삭제를 거부한다. 서로 다른 레코드 수정은 서로 충돌하지 않는다.
- `note_card_counts`: 노트별 카드 수. `quiz_progress`: 학습 범위별 누적 복습 횟수·정답·XP·최고 콤보. `weekly_expenses`: 월요일 기준 계정별 주간 지출, 예산 0은 미설정으로 취급한다.

## 권한 및 운영 경계

- DB 마이그레이션·백업/이전은 신뢰할 수 있는 관리 환경에서만 실행한다. 관리자 URL을 웹 API 연결에 재사용하지 않는다.
- `unimate_app`은 기능별 데이터만, `unimate_auth`는 인증 계정 및 세션만 접근하는 NOLOGIN 그룹 역할이다. 실제 운영 로그인 역할과 패스워드·TLS·연결 제한은 별도 준비한다. 역할 생성은 관리자 전용 명령.
- 서버가 세션 인증 후 account id를 결정하고 `withUserTransaction`에서 transaction-local GUC `unimate.user_id`를 설정한다. RLS는 해당 소유자만 허용하며 미설정은 접근 거부된다. 같은 커넥션을 재사용해도 트랜잭션 종료 시 범위가 초기화된다.
- GUC는 신뢰된 서버가 결정하는 맥락이지 별도의 사용자 인증 수단이 아니다. 브라우저에게 DB 자격 증명 또는 임의 쿼리 권한을 제공해서는 안 된다. 슈퍼유저/BYPASSRLS 역할은 RLS를 우회하므로 웹 서비스 역할에 부여하지 않는다. 기존 역할 권한이 있는 공용 클러스터 대신 UNIMATE 전용 DB/역할 사용을 권장한다.
- 실 운영 보안 테스트·TLS·인증 속도 제한·이메일 검증·계정 삭제 및 복구 정책·백업 일정 등은 공개 배포 전 별도 완료한다.

## Evidence / 검증 범위

실제 PostgreSQL 17.12(임시 전용 테스트 서버)와 Node 24.24.0에서 `npm run test:db` 실행. 17개 세부 케이스 통과(상위 테스트 포함 Node 결과 18/18). 관리 연결에서 SET LOCAL ROLE로 앱/인증 그룹의 제한 권한을 확인했다.

1. 초기 SQL 적용·재실행·체크섬 변경 감지·실패 SQL 롤백.
2. WAL을 포함한 SQLite 백업, 중복 백업 방지, 잘못된 레코드·후속 계정 실패 시 전체 롤백.
3. dry-run 후 대상 0건, 실제 이전 후 원본과 전체 필드·ID·해시/솔트·순서 일치, 세션 미이전 및 중복 실행 거부.
4. RLS·타 계정 FK·권한 분리·트랜잭션 컨텍스트 초기화.
5. 설정·일정·노트/복습 카드·메뉴/찜/지출 CRUD, 동시 revision 충돌 제어, 집계·세션 만료·AI 메타데이터.
   
실제 사용자 SQLite 파일, 운영 계정/네트워크, Docker 자체는 미검증. 테스트에서 외부 AI를 호출하지 않는다.

## Human TODO

- [x] 정규화 SQL 마이그레이션 및 DB 제약
- [x] 관계형 저장 쿼리 및 RLS / 역할 분리 기반
- [x] SQLite 백업/이전·dry-run·원본 비교·재실행 차단 및 임시 DB 검수
- [ ] 개발 PC에 PostgreSQL 설치와 초기화 (원본 SQLite 유지)
- [ ] 별도 운영 백엔드에 인증/CRUD 연결; 학교 미설정에서 처음 설정으로 이동, API 기능 등가 및 사용자 데이터 이전 검수
- [ ] 운영 로그인 역할, 전체 보안·개인정보·복구 및 공개 배포 준비
- [ ] 공식 학교/학식 연동, PDF/PPT, 학습·식사 AI 확장, PWA/모바일 앱

## AI Compact

v0.7.0: SQL 기반·repository·backup/import·테스트 실제 DB 검증 완료. SQLite 웹 API는 변경하지 않음. PostgreSQL 운영 연결 및 사용자 데이터 이전은 미진행. 마이그레이션 체크섬 관리/관리자 권한 분리. 다음 작업: DB 연결 백엔드, 단계별 API 교체 및 기능 등가·보안 테스트.
