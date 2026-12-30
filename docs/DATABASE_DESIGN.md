# UNIMATE PostgreSQL 설계 초안 (v0.6.2)

## Working Summary

현재 SQLite는 인증 계정 및 세션을 별도 테이블에 저장하되, 개인 기능 데이터는 accounts.state JSON 한 개로 관리한다. 동일 계정의 여러 탭이 동시에 수정하면 전체 revision 충돌이 발생한다. v0.6.2는 최신 상태를 읽어 재시도를 돕지만, 서로 다른 레코드 단위 저장에 적합한 운영 DB로 이동해야 한다. 아래는 다음 단계 설계이며 아직 PostgreSQL 연결/마이그레이션은 실행하지 않았다.

## 관계형 모델

| 테이블 | 주요 필드/관계 | 용도 |
| --- | --- | --- |
| users | id UUID PK, email normalized UNIQUE, name, password_hash, created_at, updated_at | 인증. 현재 scrypt 해시 이전 방안 검토 |
| sessions | token_hash PK, user_id FK, expires_at, created_at | 원본 토큰 미저장, 폐기/만료 |
| universities | id UUID PK, name, campus_name, region, source_url, verified_at nullable | 공식 데이터와 직접 입력 구분 |
| departments | id UUID PK, university_id FK, name, verified_at nullable | 학교별 학과 |
| user_profiles | user_id PK/FK, nickname, current_context_id FK, assistant_name, weekly_budget, meal_taste | 선택 설정 |
| study_contexts | id UUID PK, user_id FK, university_id FK nullable, department_id FK nullable, grade, legacy_scope, custom_school_name, custom_area, custom_department_name | 학과/학년 전환에 따른 개인 기록 분리 |
| campus_contexts | id UUID PK, user_id FK, university_id FK nullable, legacy_scope, custom_school_name, custom_area | 식사/지출의 캠퍼스 범위 |
| events | id UUID PK, user_id FK, study_context_id FK, title, kind, day, start_time, duration_minutes, event_date nullable, due_date nullable, detail, revision | 일정과 과제, 반복/단회 분리 |
| notes | id UUID PK, user_id FK, study_context_id FK, title, subject, content, summary nullable, generation_source nullable, updated_at, revision | 강의 노트 |
| study_cards | id UUID PK, note_id FK, user_id FK, question, answer, evidence nullable, position | 복습 카드, 노트 삭제 시 함께 정리 |
| quiz_attempts | id UUID PK, user_id FK, study_context_id FK, finished_at, total, correct, points, best_streak | 복습 결과 |
| meals | id UUID PK, user_id FK, campus_context_id FK, name, category, price, venue, address, detail, location_type, revision | 개인 등록 메뉴 (실시간 식당 데이터 아님) |
| favorites | user_id FK, meal_id FK, composite PK | 찜한 메뉴 |
| expenses | id UUID PK, user_id FK, campus_context_id FK, name, amount, expense_date | 지출 |
| ai_request_metrics | id UUID PK, user_id FK, provider, model, operation, status_code, duration_ms, created_at | 원문/답변/API 키 없이 사용량 및 오류 기록 |

식당 장소/메뉴의 공유 테이블과 학교 공식 시간표는 출처, 신뢰도, 승인 및 중복 관리가 정해진 뒤 별도 설계한다. 현재 사용자가 입력한 메뉴·학과 정보는 공용 데이터로 자동 승격하지 않는다.

## 권한과 데이터 무결성

- 서버가 세션에서 user_id를 결정한다. 클라이언트가 제출한 user_id를 신뢰하지 않는다.
- context 및 하위 엔티티에서 (user_id, id) 복합 UNIQUE/FK 또는 동일 소유권의 DB 제약을 적용한다. 다른 계정 참조를 DB에서도 방지한다.
- notes/study_cards 등의 각 레코드 변경은 독립 트랜잭션과 revision으로 보호한다.
- 금액은 원 단위 정수, duration 1–1440, 요일 0–6, correct <= total.
- 단회 일정과 과제 마감일은 date 타입, 시각 time without time zone, 운영 로그 timestamp with time zone; 한국 일정 UI의 날짜 계산은 Asia/Seoul 기준.
- 사용자 계정 삭제/복구/백업과 데이터 보존 정책 확정 전 운영 삭제 도입 금지.
- 운영 DB 접근 권한 분리, 준비된 파라미터 쿼리, HTTPS, 세션 만료와 인증 속도 제한, 개인정보·연령·AI 사용 동의 검토.

## 마이그레이션 계획 / DoD

1. PostgreSQL 로컬 개발 환경과 전용 DB 계정 준비(무료 로컬). 운영 호스팅 선택은 나중.
2. 버전 관리되는 SQL migration으로 테이블·인덱스·제약을 생성하고 빈 DB에서 재현.
3. 기존 SQLite 원본 백업(서버 중단 및 일관된 스냅샷), 읽기 전용 추출.
4. 각 계정의 JSON을 scope별로 분리하고 원본 ID를 보존. legacy_scope 및 정규화 규칙 검증. 유실/잘못된 UUID/고아 레코드는 격리하고 검토.
5. 트랜잭션 기반 임포터: dry-run, 계정별 레코드 수·FK·체크섬 비교, 중복 실행 방지. 기존 sessions는 새 세션으로 전환하기 위해 재로그인 요구 예정.
6. 인증/노트 CRUD/일정/메뉴/예산/퀴즈 API를 NestJS 등 운영 서버로 단계적 변경. 사용자 단위 권한 검증 및 여러 탭 동시 수정 테스트.
7. 기존 SQLite/React 개발용 API는 새 백엔드의 기능 등가·데이터 검증 및 롤백 경로 확인 후에만 교체.

## Human TODO

- [ ] PostgreSQL 실행 환경 선택(로컬 설치 또는 Docker)
- [ ] 초기 SQL migration 작성/실행 및 계정 격리 테스트
- [ ] 내보내기/가져오기 dry-run 및 백업 복구 검증
- [ ] NestJS API 엔드포인트와 인증 설계
- [ ] 공개 서비스의 데이터 보호 및 무료 리소스 한도 결정

## AI Compact

설계만 완료. 기존 SQLite 데이터는 수정하지 않음. 이전 데이터 scope 문자열을 관계형 context로 분리하되 원본 내용/ID 보존. 권한은 서버 및 DB 소유권 제약으로 강제. 실제 PostgreSQL 마이그레이션은 다음 단계.
