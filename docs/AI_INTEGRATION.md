# UNIMATE v0.6.2 / AI 연동 기록 (develop)

## 최신 변경 — v0.6.2

사용자가 새 Gemini 키를 발급하고 실제 Gemini 답변을 확인했다고 보고했다. 간헐적 응답 처리 오류는 재현되지 않았고 근본 원인 미확정. 전용 Gemini/로컬 버튼, 로그인 세션 첫 동의, 전체 JSON 검증과 완성된 JSON 코드펜스 허용, 응답 토큰 상향, 인증/전송/불완전/파싱 오류 코드 분리. 일정 초안 불량 시 등록 버튼 제외 및 안내, 일반 답변은 유지. 사용자 의도적 재시도만 허용. Gemini에 저장 기록 전송 금지 유지. 409 충돌 시 최신 상태 조회 후 사용자가 다시 저장하도록 안내; 변경 자동 재실행 금지. 노트 생성 버튼 호출 오류 및 로컬 제목 수정. [DB 설계](DATABASE_DESIGN.md) 초안 작성.

Evidence: 빌드 성공, Node AI/API 9/9, 변경 관련 Playwright 7/7 통과. 외부 요청은 테스트에서 모킹, 사용자의 실제 환경에서는 Gemini 답변 1회 이상 확인(사용자 보고). 원인 미확정 및 전체 회귀 미실행.

다음: 실제 키에서 여러 일반 질문/강의 노트 결과 확인 → PostgreSQL 개발 DB 마이그레이션 준비.

---

## 최신 Working Summary — 2026-12-30

OpenAI 직접 호출에서 HTTP 429 / credit_balance_exhausted / insufficient_quota를 확인했고, API 청구 화면에서 남은 크레딧 $0.00을 확인했다. 이에 Gemini 무료 한도를 기본 개발 제공자로 채택했다(기본 모델 gemini-3.5-flash-lite). 결제 연결 여부와 모델별 무료 이용 가능 여부는 각 프로젝트에서 확인해야 한다.

- AI_PROVIDER=gemini (기본), GEMINI_API_KEY, GEMINI_MODEL. OpenAI는 AI_PROVIDER=openai일 때만 사용. 유료 제공자로 자동 전환 금지.
- Google 무료 이용 조건에 따라 만 18세 이상, 개인정보·기밀 없는 내용만 명시적 동의 이후 전송. Gemini 비서에는 현재 입력과 한국 날짜/시간대만 전송, 저장된 개인 데이터 및 이전 대화 제외. 일괄 저장 노트 복습은 로컬.
- 키/한도/오류 시 로컬 대체, 구조화 출력과 원문 근거 검증 및 일정 확인 저장 유지.
- 공식 문서: https://ai.google.dev/gemini-api/docs/pricing / https://ai.google.dev/gemini-api/terms / https://ai.google.dev/gemini-api/docs/structured-output
- Evidence: 빌드 및 Node 테스트 8/8, AI 관련 Playwright 5/5 통과(외부 요청 모킹). 실제 Gemini 키 및 모델 응답 미검증.
- Human TODO: AI Studio Free Tier 프로젝트에서 키 발급 → .env 설정 → 비민감 강의 분석 시험 → 요약·퀴즈·일정 품질 검증. 공개 배포 전 연령·입력 정보 관리·개인정보 정책 검토 및 운영 DB/백엔드.
- AI Compact: develop v0.6.1, main v0.5.1 유지; Gemini 기본 / OpenAI 명시 선택만 / 로컬 fallback, 동의 없는 Gemini 요청 차단. 개인정보 DB 맥락 전송 금지. 실제 API smoke test 미완료.

---

## 이전 이력 — v0.6.0

## Working Summary

기존 main(v0.5.1)에서 develop을 분기했다. React 앱과 SQLite 개발용 API의 구조를 유지하면서 OpenAI Responses API 연동 및 원문 근거가 있는 퀴즈, 개인화 비서, 사용자 확인 일정 제안을 추가했다.
기본 모델은 `gpt-5.4-mini`이며 서버 `OPENAI_MODEL` 환경 변수로 변경 가능하다. 실제 키를 입력하기 전에는 외부 모델이 작동하지 않는다.

## 구현 경로

```text
Browser -> authenticated /api/ai/status
        -> POST /api/ai/analyze (사용자 입력 강의)
        -> POST /api/ai/chat (질문, 제한된 대화)
Node server -> 계정/현재 학교 범위 확인 -> OpenAI Responses API
            <- 구조화 응답 -> 서버 필드/근거 검증
Browser <- AI 또는 명시된 로컬 결과
        -> 기존 /api/state (노트 저장 / 일정은 확인 후 저장)
```

- AI는 DB 쓰기, 외부 검색, 계정 정보 접근을 직접 수행하는 도구를 받지 않는다.
- 실제 일정/노트/메뉴 데이터는 서버가 인증된 계정의 현재 범위에서 조회한다.
- 비서에 원본 강의 전체, 이메일, 세션 비밀값, 식당 주소를 포함하지 않는다. 입력 질문/대화, 일정 이름과 제한된 메모, 노트 제목·요약, 등록 메뉴와 남은 식비는 전송될 수 있다.
- 강의 요청은 원문을 전송하며 개인정보가 포함되지 않도록 화면에 안내한다.
- 강의 카드 evidence는 입력 원문의 정규화된 문자열로 검증한다. 이 검증은 답의 의미와 요약 내용의 사실성을 입증하지 않는다.
- 일회성 일정은 date, 과제는 dueDate, 반복 일정은 date 없이 저장. 기존 저장 데이터에 필드를 선택 사항으로 추가해 호환성을 유지한다.
- API 키는 서버 환경변수 전용. 요청 제한과 타임아웃은 로컬 보호 장치일 뿐 운영 수준 보안·비용 제한 검증을 대신하지 않는다.

## Evidence

- `npm run build`: 성공
- `npm run test:ai`: 5/5 통과 (가짜 fetch 제공자와 실제 로컬 HTTP/SQLite 테스트)
- Playwright: 전체 첫 실행 20/21, 상세창 선택자 수정 후 신규 AI 3/3 재검증, 21개 고유 케이스 통과
- 실제 API 키/제공자 응답·모델 품질은 미검증

## Human TODO

- [ ] 본인 API 키로 1회 강의 분석, 비서 답변, 일정 제안을 실행하여 연결과 비용 확인
- [ ] 실제 한국어 강의 노트 5종, 일정 문장 10종으로 품질/근거/날짜 검증
- [ ] PostgreSQL 관계형 ERD 및 마이그레이션 계획
- [ ] NestJS 운영 API와 인증·권한·비용 제한
- [ ] PDF/PPT 분석, 의미 기반 채점, 학교 공식 정보 및 앱 전환

## AI Compact

develop v0.6.0, main v0.5.1 유지. AI: /api/ai/status, /api/ai/analyze, /api/ai/chat, 모델 기본 gpt-5.4-mini, 로컬 fallback. 데이터 모델: Note.summary / generationSource, StudyCard.evidence, CampusEvent.date 모두 optional. 자연어 일정은 사용자 확인 후 기존 저장 API로 반영. 제공자 실제 호출 미검증(키 미설정). 다음: 실 API smoke test → PostgreSQL/NestJS.
