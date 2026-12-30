<p align="center">
  <img src="public/unimate-logo.png" width="128" alt="UNIMATE 로고" />
</p>

# UNIMATE — 나만의 대학생활 비서

**대학생활, 조금 더 가볍게.** 강의 노트와 복습, 시간표, 오늘의 식사, 식비를 한 곳에서 관리하는 대학생 맞춤형 웹 앱입니다.

> 현재 버전: **v0.7.0** · develop 브랜치 / 로컬 개발 단계 (main은 v0.5.1 유지)

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 빠른 복습 | Gemini 무료 한도 내 강의 요약·원문 근거 카드 생성(선택 동의 시), XP·콤보·오답 복습 |
| 캠퍼스 일정 | 수업, 과제, 개인 일정 등록 및 학교·학과별 관리 |
| 대학생의 한 끼 | 취향 및 저장된 메뉴 기반 추천, 식비 기록 |
| 네이버 지도 | 학교 학식·주변 식당·추천 메뉴 검색 바로가기 |
| 대학생활 비서 | 개인 데이터 로컬 질의응답, Gemini 일반 질문 및 일정 초안(확인 후 저장), 선택적 OpenAI |
| 사용자 계정 | 가입 후 로그인, 계정별 데이터 저장 |
| 반응형 UI | 모바일/PC, 탄성 모션, 모션 줄이기 설정 대응 |

## 기술 스택

- **Frontend:** React, TypeScript, Vite, Lucide
- **Local API:** Node.js, Gemini API (기본), 선택적 OpenAI Responses API
- **Storage:** SQLite (기존 웹), PostgreSQL 17+ (SQL 기반·이전 도구 및 통합 검증 완료, 웹 API 연결 예정)
- **Validation:** TypeScript build, Playwright browser and API tests
- **디자인:** 오렌지·다크 테마, UNIMATE의 U·성장의 별·연결의 궤도를 표현한 자체 로고


## 시작하기

저장소를 클론하는 경우:

```bash
git clone https://github.com/jgj1020/UNIMATE.git
cd UNIMATE
git switch develop
```

Node.js **22.13 이상** (Node 24 권장).

```bash
npm install
npm run dev
```

터미널에 표시된 로컬 주소를 열어 회원가입한 뒤 다시 로그인합니다. 학교·학과 설정은 한 화면에서 선택하거나 완전히 건너뛸 수 있습니다. 학교 미설정 상태에서도 노트·일정·추천을 이용할 수 있습니다. 처음 학교 또는 학과를 정할 때 미설정 상태의 관련 기록은 새 컨텍스트로 이동합니다. 학교 프리셋은 공식 학과·시간표 데이터가 아닙니다.

```bash
npm run build
npm run preview
```

프리뷰에도 로컬 API가 포함됩니다. dist 폴더만 정적 호스팅하면 회원가입·로그인·저장이 동작하지 않습니다.

## PostgreSQL 개발 기반 (선택)

17개 테이블, 3개 집계 뷰, 계정별 접근 제약, 레코드별 수정 충돌 제어와 백업/이전 도구를 추가했습니다. 현재 웹은 SQLite로 그대로 이용할 수 있으며 SQL 초기화 및 기존 데이터 이전은 별도입니다. [DB 설계 및 검증](docs/DATABASE_DESIGN.md) · [Windows 무료 로컬 PostgreSQL 설정과 안전한 이전](docs/POSTGRESQL_SETUP.md).

## 실제 AI 설정 (선택)

API 키 없이도 규칙 기반 퀴즈와 데이터 비서를 이용합니다. 기본 AI 제공자는 **Gemini**입니다. [Google AI Studio API Keys](https://aistudio.google.com/apikey)에서 키를 발급받고 [프로젝트](https://aistudio.google.com/projects)가 **Free Tier**인지 확인하세요. 무료 이용 가능 여부와 한도는 계정/프로젝트/모델에 따라 다릅니다. 비용 없이 개발하려면 Cloud Billing을 연결하지 마세요. 무료 한도가 소진되면 로컬로 돌아가며 결제가 필요한 제공자로 자동 전환하지 않습니다.

PowerShell에서 프로젝트 폴더의 `.env`를 편집합니다. 기존 파일이 없다면 먼저 복사하세요.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=본인의_Gemini_API_키
GEMINI_MODEL=gemini-3.5-flash-lite
```

저장하고 서버를 재시작(`Ctrl+C`, `npm run dev`)합니다. 기존 OpenAI 키가 남아 있어도 호출하지 않습니다. `AI_PROVIDER=openai`로 명시적으로 바꿀 때만 OpenAI를 사용하며 API 결제는 별도입니다. **키를 GitHub, 프론트엔드 코드, VITE_ 환경변수, 채팅 등에 넣지 마세요.** 키 유무와 실제 모델 이용 가능 여부는 구분됩니다.

### AI 사용 범위

- **Gemini 무료 사용 조건:** 만 18세 이상 사용자, 개인정보·기밀 없는 자료만. 무료 요청의 입력/출력이 서비스 개선 및 검토에 이용될 수 있습니다. [Gemini 약관](https://ai.google.dev/gemini-api/terms) · [요금](https://ai.google.dev/gemini-api/docs/pricing) · [요청 한도](https://ai.google.dev/gemini-api/docs/rate-limits).
- **강의 노트:** 최대 20,000자. 화면에 입력한 내용에 대해 첫 사용 동의 후 Gemini 전용 버튼을 직접 선택한 경우만 Gemini에 전송합니다. 저장 기록의 일괄 복습은 Gemini에 보내지 않고 로컬 추출을 사용합니다. 요약 및 정답의 정확성을 직접 확인하세요.
- **비서:** Gemini는 로그인 세션에서 최초 동의 후 전용 버튼으로 제출한 이번 일반 질문과 한국 날짜·시간대만 외부 전송합니다. 계정 정보, 저장 일정·노트·식비·메뉴, 이전 대화는 보내지 않습니다. 개인 데이터 질문은 로컬 모드로 사용하세요.
- **일정:** AI가 초안을 제안하고 사용자가 확인해야 저장됩니다. 결제 제공자인 OpenAI를 명시적으로 선택하면 기존 개인화 데이터 전송 안내와 기능이 적용됩니다.
- API는 인증 이후 호출 가능하며 계정별 동시 1회/시간당 30회, 전체 시간당 120회, 요청별 45초 제한을 적용합니다. 한도는 제공자가 보장하는 무료 한도와 별개입니다.
- 실패·미설정·무료 사용 불가 시 로컬 방식으로 동작합니다. 실제 제공자 응답, 모델 품질 및 결제 설정은 별도 실기 검수가 필요합니다.
- [Gemini 구조화 출력](https://ai.google.dev/gemini-api/docs/structured-output) · [GenerateContent API](https://ai.google.dev/api/generate-content) · [OpenAI 데이터 관리](https://platform.openai.com/docs/guides/your-data)

## 다음 단계 DB 설계

[PostgreSQL 관계형 모델과 안전한 데이터 이전 도구](docs/DATABASE_DESIGN.md)를 실제 PostgreSQL에서 검증했습니다. 운영 웹 API(NestJS 등)는 아직 연결하지 않았으며 기존 SQLite 데이터는 유지합니다.

## 기존 개발 데이터 유지

- 기존 로컬 서버를 완전히 종료하고 프로젝트 및 `data/` 폴더 전체를 백업하세요.
- Git으로 관리하는 프로젝트에서는 `git pull`로 업데이트할 수 있습니다.
- 처음 클론하는 경우 기존 로컬 DB가 필요한 사용자는 서버를 종료한 상태에서 백업한 `data/` 폴더를 새 프로젝트에 복사할 수 있습니다.
- 로컬 SQLite, 계정 데이터, 환경 비밀값, 테스트 결과 및 빌드 산출물은 저장소에 포함하지 않습니다. `data/` 및 `.env` 파일은 GitHub에 업로드하지 마세요.
- DB 기본 경로: `data/unimate.sqlite`. 테스트용 경로는 `UNIMATE_DB_PATH`로 지정할 수 있습니다.

## 실제 입력 기능

- 가입 후 로그인 화면으로 복귀. 이메일/비밀번호 검증, 중복 가입 검사 및 로그아웃, 계정별 데이터 저장.
- 가입 후 학교·학과를 선택하거나 설정을 건너뛰고 바로 시작. 학년·이름·지역·AI 이름은 내 정보의 추가 설정으로 이동. 학교 전환 시 기존 기록 유지.
- 일정: 수업, 개인 일정, 휴식, 과제, 시간, 위치/메모, 마감일 직접 등록 및 수정/삭제.
- 식사: 학교별 네이버 지도 학식/주변 식당 검색, 추천 음식 및 등록 식당의 장소 검색 링크. 한 번의 버튼으로 즉시 메뉴 추천, 선택 취향을 계정에 저장. 등록 메뉴가 없으면 일반적인 식사 아이디어를 제공하고 실제 판매 여부와 가격은 미확인으로 표시합니다. 등록 메뉴가 있으면 취향·남은 식비·찜을 비교해 추천합니다. 메뉴/가격/장소/주소 직접 등록은 선택 기능이며 실제 지출은 사용자가 금액을 입력해 저장합니다.
- 빠른 복습: 강의 내용만 붙여넣고 '퀴즈 만들고 시작'을 누르면 제목과 카드까지 자동 저장하고 퀴즈로 이동합니다. 기존 카드 없는 노트도 바로 문제 생성 가능. Gemini 전용 퀴즈 버튼으로 비민감 강의 내용의 전송을 선택하면 원문 기반 AI 요약과 카드 생성을 사용하고, 미설정 또는 실패 시 일반 강의 문장·용어·'질문 | 정답' 형식의 로컬 추출로 대체합니다. 직접 카드 수정도 지원합니다.
- 복습 게임: 실제 카드 기반 섞인 순서의 문제, 가능한 경우 객관식(다른 카드의 답 활용) 또는 단답형, 정답/오답 피드백, 기본 100 XP + 연속 정답 보너스, 게임 결과 및 최고 콤보 저장, 오답만 재도전.
- 모션: 로그인 오로라·오브·공부/일정/음식 아이콘의 탄성 움직임, 페이지와 카드 진입 오버슈트, 버튼 클릭 반동, 탐색 아이콘, 퀴즈 XP/콤보/진행률, 결과 축하 효과. 모바일/태블릿/PC 반응형 및 reduced-motion 대응.
- 비서: 저장 기록은 로컬 질의응답, Gemini는 명시적으로 선택한 일반 질문 및 일정 초안을 생성합니다. OpenAI는 별도 선택 시에만 사용합니다.

## 지도 연결

- 학교를 선택한 뒤 홈 또는 한 끼의 학식 위치/주변 식당 검색을 이용합니다. 등록 식당은 식당 이름과 주소(있는 경우)를 조합해 검색하고, 추천 메뉴는 학교 이름과 음식 이름으로 검색합니다.
- 브라우저 새 탭의 NAVER 지도 검색에서 실제 장소를 선택한 뒤 길찾기를 사용하세요. 모바일은 설치된 NAVER 지도 앱의 검색 URL scheme도 선택할 수 있습니다. 웹 링크는 앱이 설치되지 않아도 이용할 수 있도록 별도로 제공됩니다.
- 지도 검색은 사용자 동작으로만 외부로 전달되며 현재 위치를 수집하지 않습니다. 학교 미설정 시 일반 검색만 수행합니다. 자동 학식 데이터·장소 좌표·영업 여부·경로·가격 데이터는 UNIMATE에서 검증하거나 수집하지 않습니다. 웹 링크 생성과 새 탭 연결을 자동 테스트하고, 실제 지도 검색 결과 및 Android/iOS 네이티브 앱 실행은 별도 실기기 확인이 필요합니다.
- 앱 URL scheme 공식 문서: https://guide.ncloud-docs.com/docs/application-maps-url-scheme-vpc

## 개발 현황 및 공개 배포 전 주의

- 목업 일정/식당/가격/노트/복습 문제는 제거했으며 새 계정은 빈 데이터로 시작합니다. 추천 화면은 실제 식당 데이터가 없더라도 일반 식사 아이디어를 제공합니다(등록 데이터 아님). 실제 대학 공식 학사 정보나 식당 API와 동기화하지 않습니다.
- 로컬 API는 Vite 개발/프리뷰용입니다. 비밀번호는 salt와 scrypt 해시로 저장하며 서버 측 세션을 사용합니다. 이메일 소유권 확인, 비밀번호 재설정, 서비스용 보안 감사, 속도 제한, HTTPS, 백업 운영은 미구현입니다. 공개 인터넷에 개발 서버를 노출하지 마세요.
- 현재 SQLite는 로컬 개발용입니다. 공개 서비스 전 별도 운영 백엔드와 DB(NestJS/PostgreSQL 등), 강화된 인증, 개인정보 처리 및 권한 검증, 운영 정책이 필요합니다.
- 퀴즈 생성 및 비서에 기본 Gemini 무료 한도 연동 및 선택적 OpenAI 연동을 구현했습니다. 공개 배포 전 개인정보 정책·연령 및 비민감 입력 보장에 대한 검토가 필요합니다. 직접 등록한 음식 추천 화면은 아직 규칙형이며 학식/식당 실시간 정보는 미연결입니다. 의미 평가, PDF/PPT 분석, 음성 호출, 공식 학교·학식 데이터 연동은 다음 개발 단계입니다.
- 단답형 채점은 공백/대소문자 등을 정규화한 문자열 비교이며 의미가 같은 다른 표현의 AI 채점은 미구현입니다.
- 실제 물리 Android/iOS 기기 성능 및 앱 배포는 아직 검증하지 않았습니다.

## 소스 구조

```
src/
  App.tsx                 # 사용자 세션, 학교 컨텍스트, 데이터 저장
  styles.css              # 반응형, UI, 모션
  types.ts                # 계정/입력 데이터 타입
  components/             # 학교 설정, 레이아웃, 모달, 퀴즈 게임
  data/api.ts             # 로컬 서버 API
  data/campus.ts          # 학교 선택, 로컬 데이터 도우미
  data/quiz.ts            # 강의 내용 추출·카드 기반 문제 및 채점
  data/mealRecommend.ts   # 실사용 메뉴·취향과 일반 식사 아이디어 추천
  data/naverMap.ts        # 학교·식당·추천 메뉴 검색 링크 생성
  components/NaverMapLink.tsx # 네이버 지도 웹/앱 링크
  components/useSpringFeedback.ts # 사용자 클릭 반동 피드백
  pages/                  # 로그인, 홈, 일정, 비서, 노트, 식사, 내 정보
server/api.mjs            # Node SQLite API: 인증, 세션, 입력 검증, 저장, AI 요청 라우팅
server/ai.mjs             # Gemini/OpenAI 요청, 출력 검증, 요청 제한
server/tests/             # 네트워크 호출 없이 AI 서버 검증
server/db/                # PostgreSQL 연결·쿼리·마이그레이션·이전/백업
db/                       # SQL 스키마·역할·개발 환경·실제 DB 통합 테스트
tests/                    # 브라우저·API 검수
vite.config.ts            # 로컬 API 연결
```

## 테스트

```bash
npx playwright install chromium
npm test
npm run test:ai
```

시스템 Chromium을 사용하는 Linux CI는 `CHROMIUM_EXECUTABLE=/path/to/chromium npm test`로 지정할 수 있습니다.
테스트는 임시 SQLite DB를 사용하며 실제 사용자 DB에 영향을 주지 않습니다. 브라우저 테스트 서버는 실제 AI 요청을 비활성화하고, 새 AI 검증은 가짜 제공자/응답으로 수행되어 API 과금이 발생하지 않습니다.

검수 항목: 가입→로그인, 학교 설정 건너뛰기, 빠른 복습과 기존 노트 자동 카드 생성/저장, 계정 분리, 학교 전환, 네이버 지도 검색 URL·새 탭 동작, 로그인 탄성 모션 및 reduced-motion, 메뉴 추천 및 취향 저장, 실제 지출, 복습 결과/오답 재도전, 320~1440px 화면, reduced-motion, 인증·저장 충돌 검사. 검증 결과는 CHANGELOG.md를 참고하세요.

PostgreSQL 통합 테스트는 별도 빈 테스트 DB를 지정한 후 `npm run test:db`로 실행합니다. [테스트 DB 준비](docs/POSTGRESQL_SETUP.md#2-전용-테스트-데이터베이스).

## 다음 개발 단계

- [x] 실제 AI 모델 연결 코드 (강의 텍스트 분석·질의응답·일정 초안)
- [ ] 유효 키로 실제 AI 요청 및 품질 검증
- [ ] PDF/PPT 분석, 의미 기반 채점 및 장기 학습 기록
- [ ] 공식 학교·학식 데이터 연동
- [x] PostgreSQL 초기 SQL·저장 쿼리·검증된 기존 데이터 이전 기반
- [ ] PostgreSQL 웹 API 연결 및 실제 데이터 이전 검수
- [ ] 배포용 인증, HTTPS·보안 점검
- [ ] 모바일 앱 전환 및 실기기 검수

라이선스는 아직 지정하지 않았습니다.
