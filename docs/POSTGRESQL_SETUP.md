# 무료 로컬 PostgreSQL 시작 및 기존 데이터 이전

현재 UNIMATE(v0.7.0) 웹은 SQLite를 계속 사용한다. 이 문서는 PostgreSQL 기반을 개별적으로 준비하고 검증하는 절차다. 클라우드 결제 계정은 필요하지 않다. **아직 SQLite 사용자 DB를 운영 PostgreSQL로 전환하지 말 것.**

## 1. 설치/초기화

Node 24 권장. PostgreSQL 17 이상이 필요하다. Windows PowerShell에서 저장소 폴더를 열고:

```powershell
cd "$HOME\Downloads\UNIMATE"
git switch develop
git pull origin develop
npm install
npm pkg get version
```

기존 `.env`는 Gemini 키가 있으므로 덮어쓰지 않는다. Docker Desktop/Compose 사용 가능 시 아래 두 항목만 추가한다. 이미 설치된 PostgreSQL을 사용해도 된다(전용 DB를 직접 만들고 URL 지정). 비밀번호는 아래 설명용 문자열을 복사하지 말고 충분히 강한 로컬 전용 값으로 바꾼다. URL 속 비밀번호의 특수 문자는 퍼센트 인코딩해야 한다.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

```dotenv
UNIMATE_POSTGRES_PASSWORD=YOUR_LOCAL_PASSWORD
UNIMATE_POSTGRES_URL=postgresql://unimate_admin:YOUR_LOCAL_PASSWORD@127.0.0.1:54329/unimate
```

```powershell
docker compose --env-file .env -f db/compose.yaml up -d
docker compose --env-file .env -f db/compose.yaml ps
npm run db:migrate
npm run db:roles
npm run db:status
```

DB가 healthy 상태인지 먼저 확인한다. 기존 Docker 볼륨을 사용하면 초기 생성 시 설정된 비밀번호가 유지된다. `docker compose down -v`는 데이터를 삭제하므로 실행하지 않는다. 네트워크는 루프백 주소에만 바인딩하며 공개 서버 구성으로 사용하지 않는다. `UNIMATE_POSTGRES_URL`은 마이그레이션/관리 전용이며 VITE_ 접두사를 사용하면 안 된다.

빈 DB를 처음 초기화한 상태에서 예상하는 상태:

- `applied`: 001_initial.sql
- `pending`: 빈 배열
- `consistent`: true
- `tables`: 17

이 도구는 체크섬이 달라진 SQL 또는 적용 이력이 없는 기존 테이블을 거부한다. 적용 후 SQL 변경이 필요할 경우 002_*.sql 같은 새 마이그레이션을 추가한다.

## 2. 전용 테스트 데이터베이스

실제 사용자 데이터 없이 테스트한다. 아래 DB 이름은 반드시 unimate_test로 시작하며 이미 unimate 스키마가 있으면 테스트를 거부한다. 전용 테스트 클러스터 권장. 매 실행마다 새 DB명을 사용한다.

```powershell
docker compose --env-file .env -f db/compose.yaml exec postgres psql -U unimate_admin -d postgres -c "CREATE DATABASE unimate_test_01;"
$env:UNIMATE_TEST_DATABASE_URL = "postgresql://unimate_admin:YOUR_LOCAL_PASSWORD@127.0.0.1:54329/unimate_test_01"
npm run test:db
Remove-Item Env:UNIMATE_TEST_DATABASE_URL
```

테스트에는 로그인 역할 대신 관리자 연결에서 SET LOCAL ROLE을 사용해 별도 그룹 권한을 검사하는 단계가 있다. 테스트 URL에는 운영 DB를 절대 지정하지 않는다. 테스트는 원래의 SQLite 파일을 읽지 않는다. 테스트 DB는 자동 삭제하지 않는다.

## 3. SQLite 백업 및 이전 사전 검사 (백엔드 전환 때)

Node 22.16 이상(백업 API) 또는 Node 24가 필요하다. 먼저 개발 서버를 Ctrl+C로 종료하고 `data/unimate.sqlite`가 실제 이용 중인 DB인지 확인한다. 별도 UNIMATE_DB_PATH 설정을 사용했다면 원본 경로를 해당 파일로 변경한다.

```powershell
npm run db:backup -- --source data/unimate.sqlite --out data/backups/unimate-before-postgres.sqlite
npm run db:import -- --source data/backups/unimate-before-postgres.sqlite --dry-run
```

백업은 기존 파일에 덮어쓰지 않으며 온라인 SQLite 스냅샷(기존 WAL 포함)을 이용하고 무결성을 확인한다. `DRY_RUN_ROLLED_BACK` 상태와 계정/각 기능의 개수 및 `roundTripVerified: true`를 검토한다. 오류가 있으면 원본을 임의 변경하지 말고 원인을 확인한다. 정상 검사에서도 DB 내용은 전부 롤백된다.

실제 이전은 전환 시 백업 및 dry-run을 완료하고 **사용자가 직접 승인한 후** 실행한다.

```powershell
# 아직 실행하지 말 것: 실제 빈 대상 DB에 데이터 저장
npm run db:import -- --source data/backups/unimate-before-postgres.sqlite --apply
```

이전 도구는 기존 ID·scrypt 해시/솔트·개별 기록·배열 순서·원본 범위를 보존하고 재구성 비교 후 전체 커밋한다. 현재 로그인 세션은 이전하지 않는다(새 백엔드 전환 시 재로그인). 원본은 읽기 전용이며 PostgreSQL 대상에 계정 또는 이전 이력이 존재하면 덮어쓰지 않는다. 기존 SQLite API를 계속 사용하는 동안 데이터는 자동으로 동기화되지 않는다. 전환 완료 전까지 실제 사용자 데이터는 SQLite에만 유지한다.

## 4. 이후 API 연결

`server/db/repository.mjs`와 `server/db/connection.mjs`를 운영용 백엔드에서 사용한다. 관리자 연결을 앱으로 넘기지 않는다. 관리자는 별도 NOLOGIN 그룹 `unimate_app`과 `unimate_auth`를 부여할 각각의 최소권한 로그인(별도 비밀번호)을 생성하고, 실제 운영 URL과 비밀은 서버에서 저장한다. DB 인증·역할 전환·세션·입력 검증·기능 등가 및 백업 복원 테스트를 완료한 후에만 기존 데이터 저장 API를 변경한다.

참고: [PostgreSQL 제약](https://www.postgresql.org/docs/17/ddl-constraints.html), [행 수준 보안](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [advisory lock](https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS).
