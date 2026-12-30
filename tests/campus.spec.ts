import { test,expect,type Page } from '@playwright/test';
const password='Test-only-2026!';
function email(){return `tester-${crypto.randomUUID()}@example.test`;}
async function register(page:Page,mail:string){
 await page.goto('/');
 await page.getByRole('button',{name:'회원가입',exact:true}).click();
 await page.getByLabel('이름 또는 별명').fill('테스트');
 await page.getByLabel('이메일',{exact:true}).fill(mail);
 await page.getByLabel('비밀번호',{exact:true}).fill(password);
 await page.getByLabel('비밀번호 확인').fill(password);
 await page.getByRole('button',{name:'회원가입 완료'}).click();
 await expect(page.getByRole('status')).toContainText('회원가입이 완료');
 await expect(page.getByRole('button',{name:'로그인',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'반가워요!'})).toBeVisible();
 await expect(page.getByLabel('비밀번호',{exact:true})).toHaveValue('');
}
async function login(page:Page,mail:string,pw=password){
 await page.getByLabel('이메일',{exact:true}).fill(mail);
 await page.getByLabel('비밀번호',{exact:true}).fill(pw);
 await page.getByRole('button',{name:'로그인',exact:true}).click();
}
async function setup(page:Page,mail=email(),department='소프트웨어학과'){
 await register(page,mail);
 await login(page,mail);
 await page.getByLabel('학교',{exact:true}).selectOption('daelim');
 await page.getByLabel('학과',{exact:true}).fill(department);
 await page.getByRole('button',{name:'대학생활 시작'}).click();
 await expect(page.getByRole('heading',{name:'테스트님, 반가워요.'})).toBeVisible();
 return mail;
}
async function go(page:Page,name:string){
 await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name,exact:true}).click();
}
async function addNote(page:Page,title='직접 작성한 강의',body='원주율 | 3.14\n대한민국 수도 | 서울\n일주일의 일수 | 7'){
 await page.getByRole('button',{name:'노트',exact:true}).click();
 await page.getByLabel('제목',{exact:true}).fill(title);
 await page.getByLabel('과목',{exact:true}).fill('내 과목');
 await page.getByLabel('강의 내용',{exact:true}).fill(body);
 await page.getByRole('button',{name:'강의 내용으로 퀴즈 카드 만들기'}).click();
 await page.getByRole('button',{name:'노트 저장'}).click();
 await expect(page.getByText(title,{exact:true})).toBeVisible();
}
async function noOverflow(page:Page){
 const sizes=await page.evaluate(()=>({viewport:innerWidth,scroll:document.documentElement.scrollWidth}));
 expect(sizes.scroll,`${sizes.scroll} > ${sizes.viewport}`).toBeLessThanOrEqual(sizes.viewport+1);
}
test('회원가입 후 로그인, 비밀번호 확인, 세션, 다른 계정의 데이터 격리',async({page})=>{
 const mail=email();await register(page,mail);
 await login(page,mail,'Wrong-only-123!');
 await expect(page.getByRole('alert')).toContainText('일치하지');
 await login(page,mail);
 await page.getByLabel('학교',{exact:true}).selectOption('daelim');await page.getByLabel('학과',{exact:true}).fill('디자인학과');await page.getByRole('button',{name:'대학생활 시작'}).click();
 await expect(page.getByRole('heading',{name:'테스트님, 반가워요.'})).toBeVisible();
 await go(page,'강의 노트');await addNote(page,'내 계정의 노트');
 await page.reload();await expect(page.getByRole('heading',{name:'테스트님, 반가워요.'})).toBeVisible();
 await go(page,'강의 노트');await expect(page.getByText('내 계정의 노트',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await page.locator('.logout-mobile').click();
 await expect(page.getByRole('button',{name:'로그인',exact:true})).toBeVisible();
 await setup(page,email(),'다른 학과');await go(page,'강의 노트');await expect(page.getByText('내 계정의 노트',{exact:true})).toHaveCount(0);
 await expect(page.getByText('첫 강의 노트를 만들어 보세요')).toBeVisible();
});
test('예시 데이터 없음, 일정 생성·수정, 학교 전환 후 원래 학교 데이터 복원',async({page})=>{
 await setup(page);await go(page,'일정');
 await expect(page.getByText('등록된 과제가 없어요')).toBeVisible();
 await page.locator('.page-heading').getByRole('button',{name:'일정',exact:true}).click();
 await page.getByLabel('일정 이름').fill('내 실제 수업');await page.getByLabel('시작 시간').fill('11:00');
 await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page.getByText('내 실제 수업',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'내 실제 수업 수정'}).click();await page.getByLabel('일정 이름').fill('수정한 수업');await page.getByRole('button',{name:'저장',exact:true}).click();await expect(page.getByText('수정한 수업',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await page.getByLabel('학교',{exact:true}).selectOption('dongyang');await page.getByLabel('학과',{exact:true}).fill('디자인학과');await page.getByRole('button',{name:'변경사항 저장'}).click();await go(page,'일정');await expect(page.getByText('수정한 수업',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await page.getByLabel('학교',{exact:true}).selectOption('daelim');await page.getByLabel('학과',{exact:true}).fill('소프트웨어학과');await page.getByRole('button',{name:'변경사항 저장'}).click();await go(page,'일정');await expect(page.getByText('수정한 수업',{exact:true})).toBeVisible();
});
test('메뉴 직접 등록, 학식/교외 필터, 실제 예산과 식비 기록, AI 로컬 응답',async({page})=>{
 await setup(page);await go(page,'한 끼');await expect(page.getByText('등록된 메뉴가 아직 없어요')).toBeVisible();
 await page.getByRole('button',{name:'예산 설정'}).click();await page.getByLabel('예산 (원)').fill('40000');await page.getByRole('button',{name:'예산 저장'}).click();
 await page.locator('.page-heading').getByRole('button',{name:'메뉴',exact:true}).click();await page.getByLabel('식당 또는 학식 이름').fill('내가 등록한 식당');await page.getByLabel('메뉴 이름').fill('실제 점심');await page.getByLabel('가격 (원)').fill('6500');await page.getByRole('button',{name:'저장',exact:true}).click();
 await page.getByRole('button',{name:'학교 주변',exact:true}).click();await expect(page.locator('.meal-card')).toHaveCount(0);
 await page.getByRole('button',{name:'교내 학식',exact:true}).click();await expect(page.locator('.meal-card').getByRole('heading',{name:'실제 점심'})).toBeVisible();
 await page.getByRole('button',{name:'지출 기록'}).click();await page.getByRole('button',{name:'지출 저장'}).click();await expect(page.locator('.budget')).toContainText('6,500원');await expect(page.locator('.budget')).toContainText('33,500원 남음');
 await page.getByRole('button',{name:'실제 점심 찜하기'}).click();await page.getByRole('button',{name:'찜한 메뉴'}).click();await expect(page.locator('.meal-card')).toHaveCount(1);
 await go(page,'AI 비서');await page.getByRole('button',{name:'점심 뭐 먹지?'}).click();await expect(page.locator('.bubble.assistant').last()).toContainText('실제 점심');await expect(page.locator('.bubble.assistant').last()).toContainText('6,500원');
});
test('복습 카드로 실제 객관식 생성, 콤보와 XP, 결과/오답 기록 및 저장',async({page})=>{
 await setup(page);await go(page,'강의 노트');await addNote(page);
 await page.getByRole('button',{name:'복습 퀴즈 시작'}).click();
 const answerMap:Record<string,string>={'원주율':'3.14','대한민국 수도':'서울','일주일의 일수':'7'};
 for(let i=0;i<3;i++){
  const question=await page.locator('.quiz-question h1').innerText();
  const right=answerMap[question];expect(right).toBeTruthy();
  if(i===2)await page.locator('.quiz-option').filter({hasNotText:right}).first().click();else await page.locator('.quiz-option').filter({hasText:right}).click();
  await expect(page.locator('.quiz-feedback')).toBeVisible();
  await page.getByRole('button',{name:i===2?'결과 확인':'다음 문제'}).click();
 }
 await expect(page.getByRole('heading',{name:'복습 완료!'})).toBeVisible();await expect(page.locator('.score-ring')).toContainText('67%');await expect(page.locator('.result-stats')).toContainText('+225');await expect(page.getByText('다시 볼 카드 1개')).toBeVisible();
 await page.getByRole('button',{name:'오답 복습'}).click();await expect(page.locator('.quiz-count')).toContainText('1 / 1');
 const question=await page.locator('.quiz-question h1').innerText();await page.getByLabel('정답 입력').fill(answerMap[question]);await page.getByRole('button',{name:'확인',exact:true}).click();await page.getByRole('button',{name:'결과 확인'}).click();
 await expect(page.locator('.score-ring')).toContainText('100%');await page.getByRole('button',{name:'노트로 돌아가기'}).click();await expect(page.getByText('최근 복습 결과')).toBeVisible();await expect(page.getByText('1/1 정답')).toBeVisible();
});
for(const width of [320,390,768,1024,1440]){
 test(`${width}px 레이아웃, 화면 전환 및 가로 넘침 없음`,async({page})=>{
  await page.setViewportSize({width,height:width<760?800:900});await page.goto('/');await noOverflow(page);await setup(page);
  await noOverflow(page);for(const name of ['일정','AI 비서','강의 노트','한 끼','홈']){await go(page,name);await noOverflow(page);}
  await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await noOverflow(page);
 });
}
test('reduced-motion을 반영하고 일반 사용자에게는 페이지 모션 표시',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await setup(page);
 const duration=await page.locator('.route-enter').evaluate(el=>getComputedStyle(el).animationDuration);expect(parseFloat(duration)).toBeLessThan(.01);
 await page.emulateMedia({reducedMotion:'no-preference'});await go(page,'강의 노트');
 expect(await page.locator('.route-enter').evaluate(el=>parseFloat(getComputedStyle(el).animationDuration))).toBeGreaterThan(.2);
});

test('일반 강의 내용만 붙여넣고 저장해도 복습 카드 자동 생성 및 퀴즈 실행',async({page})=>{
 await setup(page);await go(page,'강의 노트');
 await page.getByRole('button',{name:'노트',exact:true}).click();
 await page.getByLabel('제목',{exact:true}).fill('운영체제의 이해');
 await page.getByLabel('강의 내용',{exact:true}).fill('## 운영체제(OS)\n운영체제는 컴퓨터의 하드웨어와 소프트웨어 자원을 관리하는 시스템 소프트웨어이다.\n- 프로세스: 실행 중인 프로그램으로 독립적인 메모리 공간을 가진다.\n- 스레드: 프로세스 내부에서 작업을 수행하는 실행 단위이다.\n- RAM: 프로그램 데이터를 임시 저장하는 휘발성 메모리이다.\n여러 프로그램을 동시에 실행할 수 있다.');
 // No manual card creation and no "question | answer" import button.
 await page.getByRole('button',{name:'노트 저장'}).click();
 await expect(page.getByText('운영체제의 이해',{exact:true})).toBeVisible();
 await expect(page.locator('.note-list-item')).toContainText('복습 카드 5개');
 await page.getByRole('button',{name:'복습 퀴즈 시작'}).click();
 await expect(page.locator('.quiz-count')).toContainText('1 / 5');
 for(let i=0;i<5;i++){
  await page.locator('.quiz-option').first().click();
  await expect(page.locator('.quiz-feedback')).toBeVisible();
  await page.getByRole('button',{name:i===4?'결과 확인':'다음 문제'}).click();
 }
 await expect(page.getByRole('heading',{name:'복습 완료!'})).toBeVisible();
 await page.getByRole('button',{name:'노트로 돌아가기'}).click();
 await page.reload();await go(page,'강의 노트');
 await expect(page.locator('.note-list-item')).toContainText('복습 카드 5개');
 await expect(page.getByText('최근 복습 결과')).toBeVisible();
});

test('v0.3.0 이전에 저장한 카드 없는 노트도 즉시 퀴즈 만들기 후 영구 저장',async({page})=>{
 await setup(page);
 // Install a valid legacy note with no study cards using the actual authenticated API.
 const session=await page.evaluate(async()=>await (await fetch('/api/session')).json());
 const {contextKey}=await import('../src/data/campus');
 const legacy={id:crypto.randomUUID(),scope:contextKey(session.state.profile),title:'이전 버전 강의 노트',subject:'컴퓨터공학',content:'프로세스: 실행 중에 메모리에 적재된 프로그램이다.\n스레드: 프로세스 안에서 동작하는 실행 단위이다.',cards:[],updatedAt:new Date().toISOString()};
 const saved=await page.evaluate(async({session,legacy})=>{
  const result=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:session.revision,state:{...session.state,notes:[legacy]}})});
  return result.status;
 },{session,legacy});
 expect(saved).toBe(200);
 await page.reload();await go(page,'강의 노트');
 await page.getByRole('button',{name:'퀴즈 만들기',exact:true}).click();
 await expect(page.locator('.quiz-count')).toContainText('1 / 2');
 const current=await page.locator('.quiz-question h1').innerText();
 await page.getByLabel('정답 입력').fill(current.includes('메모리')?'프로세스':'스레드');
 await page.getByRole('button',{name:'확인',exact:true}).click();
 await expect(page.locator('.quiz-feedback')).toContainText('정답!');
 await page.getByRole('button',{name:'다음 문제'}).click();
 const next=await page.locator('.quiz-question h1').innerText();
 await page.getByLabel('정답 입력').fill(next.includes('메모리')?'프로세스':'스레드');
 await page.getByRole('button',{name:'확인',exact:true}).click();
 await page.getByRole('button',{name:'결과 확인'}).click();
 await expect(page.locator('.score-ring')).toContainText('100%');
 await page.getByRole('button',{name:'노트로 돌아가기'}).click();
 await expect(page.locator('.note-list-item')).toContainText('복습 카드 2개');
});

test('설정 건너뛰기, 내용만으로 퀴즈 바로 시작, 학교 설정 후에도 기록 유지',async({page})=>{
 await register(page,email());const mail=await page.getByLabel('이메일',{exact:true}).inputValue();await login(page,mail);
 await page.getByRole('button',{name:'설정 건너뛰기'}).click();
 await expect(page.getByRole('heading',{name:'테스트님, 반가워요.'})).toBeVisible();
 await go(page,'강의 노트');
 await page.getByLabel('빠른 복습 강의 내용').fill('운영체제는 하드웨어와 소프트웨어 자원을 관리하는 시스템 소프트웨어이다.\n프로세스: 실행 중인 프로그램이다.\n스레드: 프로세스 내부의 실행 단위이다.');
 await page.getByRole('button',{name:'퀴즈 만들고 시작'}).click();
 await expect(page.locator('.quiz-count')).toContainText('1 / 3');
 await page.getByRole('button',{name:'종료',exact:true}).click();
 await expect(page.locator('.note-list-item')).toHaveCount(1);
 await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await page.getByLabel('학교',{exact:true}).selectOption('daelim');await page.getByLabel('학과',{exact:true}).fill('소프트웨어학과');await page.getByRole('button',{name:'변경사항 저장'}).click();
 await go(page,'강의 노트');await expect(page.locator('.note-list-item')).toHaveCount(1);await expect(page.locator('.note-list-item')).toContainText('복습 카드 3개');
});

test('등록 메뉴 없이 메뉴 추천, 취향 선택 및 재추천, 지출 기록은 실제 입력',async({page})=>{
 await setup(page);await go(page,'한 끼');
 await expect(page.locator('.recommend-copy')).toContainText('일반 메뉴 아이디어');
 await expect(page.locator('.recommend-copy')).toContainText('판매 여부·가격은 아직 확인되지 않았어요');
 await page.getByRole('button',{name:'면 요리',exact:true}).click();await expect(page.getByRole('button',{name:'면 요리',exact:true})).toHaveAttribute('aria-pressed','true');
 const first=await page.locator('.recommend-copy h2').innerText();
 await page.getByRole('button',{name:'메뉴 골라줘'}).click();await expect(page.locator('.recommend-copy h2')).not.toHaveText(first);
 const chosen=await page.locator('.recommend-copy h2').innerText();
 await page.getByRole('button',{name:'이 메뉴로 기록'}).click();
 await expect(page.getByLabel('지출 이름')).toHaveValue(chosen);await expect(page.getByLabel('금액 (원)')).toHaveValue('');
 await page.getByLabel('금액 (원)').fill('6000');await page.getByRole('button',{name:'지출 저장'}).click();
 await expect(page.locator('.budget')).toContainText('6,000원');
 await page.reload();await go(page,'한 끼');await expect(page.getByRole('button',{name:'면 요리',exact:true})).toHaveAttribute('aria-pressed','true');
 await go(page,'AI 비서');await page.getByRole('button',{name:'점심 뭐 먹지?'}).click();await expect(page.locator('.bubble.assistant').last()).toContainText('일반 메뉴 아이디어');
});

test('네이버 지도: 학교·추천 메뉴·등록 식당 주소를 검색하고 새 탭으로 열기',async({page,context})=>{
 await setup(page);await go(page,'한 끼');
 const search=(q:string)=>'https://map.naver.com/p/search/'+encodeURIComponent(q);
 const cafeteria=page.getByRole('link',{name:/학식 위치/});
 const nearby=page.getByRole('link',{name:/주변 식당/});
 await expect(cafeteria).toHaveAttribute('href',search('대림대학교 학생식당'));
 await expect(nearby).toHaveAttribute('href',search('대림대학교 음식점'));
 const idea=await page.locator('.recommend-copy h2').innerText();
 await expect(page.getByRole('link',{name:'네이버 지도에서 찾기',exact:true})).toHaveAttribute('href',search('대림대학교 '+idea+' 음식점'));
 // Verify external navigation without asking the real Naver server to return results.
 await context.route('https://map.naver.com/**',route=>route.fulfill({status:200,contentType:'text/plain',body:'map search navigation test'}));
 const popupPromise=page.waitForEvent('popup');await cafeteria.click();
 const popup=await popupPromise;await popup.waitForLoadState();
 expect(popup.url()).toBe(search('대림대학교 학생식당'));await popup.close();
 await page.locator('.page-heading').getByRole('button',{name:'메뉴',exact:true}).click();
 await page.getByLabel('식사 위치').selectOption('nearby');
 await page.getByLabel('식당 또는 학식 이름').fill('테스트 식당 & 카페');
 await page.getByLabel('메뉴 이름').fill('테스트 식사');
 await page.getByLabel('가격 (원)').fill('8000');
 await page.getByLabel('위치 (선택)').fill('테스트로 12');
 await page.getByRole('button',{name:'저장',exact:true}).click();
 await expect(page.getByRole('link',{name:'테스트 식사 위치 네이버 지도에서 찾기'})).toHaveAttribute('href',search('테스트 식당 & 카페 테스트로 12'));
 await page.setViewportSize({width:390,height:844});
 const appLink=page.getByRole('link',{name:'네이버 지도 앱에서 학식 검색'});
 await expect(appLink).toBeVisible();
 const appURL=new URL((await appLink.getAttribute('href'))!);
 expect(appURL.protocol).toBe('nmap:');expect(appURL.host).toBe('search');expect(appURL.searchParams.get('query')).toBe('대림대학교 학생식당');expect(appURL.searchParams.get('appname')).toContain('http://127.0.0.1:');
 await noOverflow(page);
 await page.getByRole('button',{name:'학교 및 학과 설정'}).click();await page.getByLabel('학교',{exact:true}).selectOption('dongyang');await page.getByRole('button',{name:'변경사항 저장'}).click();await go(page,'한 끼');
 await expect(page.getByRole('link',{name:/학식 위치/})).toHaveAttribute('href',search('동양미래대학교 학생식당'));
});

test('로그인 오브와 버튼 탄성 모션 및 움직임 줄이기',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await expect(page.locator('.login-core')).toBeVisible();
 await expect(page.locator('.login-float')).toHaveCount(3);
 expect(await page.locator('.login-core').evaluate(el=>getComputedStyle(el).animationName)).toBe('login-core-hop');
 await noOverflow(page);
 const toggle=page.locator('.password-toggle');await toggle.click();
 const active=await toggle.evaluate(el=>el.getAnimations().some(a=>a.effect instanceof KeyframeEffect&&a.effect.getKeyframes().some(k=>'scale' in k)));
 expect(active).toBe(true);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(375);
 expect(await page.locator('.login-core').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
 await toggle.click();
 expect(await toggle.evaluate(el=>el.getAnimations().some(a=>a.effect instanceof KeyframeEffect&&a.effect.getKeyframes().some(k=>'scale' in k)))).toBe(false);
});

test('UNIMATE 로고가 로그인과 앱 헤더에 표시되고 favicon이 로드됨',async({page})=>{
 await page.goto('/');
 const brand=page.locator('.login-visual .brand img.brand-icon');
 await expect(brand).toBeVisible();
 expect(await brand.evaluate(el=>(el as HTMLImageElement).complete&&(el as HTMLImageElement).naturalWidth===256)).toBe(true);
 await expect(page.locator('.login-core img.brand-icon')).toBeVisible();
 await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href','/unimate-favicon.png');
 const icon=await page.request.get('/unimate-favicon.png');expect(icon.ok()).toBe(true);expect(icon.headers()['content-type']).toContain('image/png');
 await setup(page);
 await expect(page.locator('.sidebar .brand img.brand-icon')).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('.mobile-brand .brand img.brand-icon')).toBeVisible();await noOverflow(page);
});

test('AI 강의 분석: 요약 및 원문 근거, 퀴즈 및 실제 DB 저장',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);
 await page.route('**/api/ai/status',r=>r.fulfill({json:{configured:true,provider:'OpenAI',model:'test-model'}}));
 const content='프로세스는 실행 중인 프로그램이다.';
 await page.route('**/api/ai/analyze',async r=>{
  expect(r.request().postDataJSON()).toEqual({content});
  await r.fulfill({json:{title:'프로세스 개념',summary:'실행 중인 프로그램을 프로세스라고 부른다.',source:'ai',cards:[{id:'ai-card-test',question:'프로세스란?',answer:'실행 중인 프로그램',evidence:content}]}});
 });
 await go(page,'강의 노트');await expect(page.getByText('OpenAI 분석 · 모델 연결은 요청 시 확인')).toBeVisible();
 await page.getByLabel('빠른 복습 강의 내용').fill(content);await page.getByRole('button',{name:'퀴즈 만들고 시작'}).click();
 await expect(page.locator('.quiz-question h1')).toHaveText('프로세스란?');
 await page.getByLabel('정답 입력').fill('실행 중인 프로그램');await page.getByRole('button',{name:'확인',exact:true}).click();
 await expect(page.locator('.quiz-feedback')).toContainText('원문 근거: '+content);
 await page.getByRole('button',{name:'결과 확인'}).click();await page.getByRole('button',{name:'노트로 돌아가기'}).click();
 await expect(page.locator('.note-list-item')).toContainText('AI 분석');
 await page.reload();await go(page,'강의 노트');await page.getByRole('button',{name:/프로세스 개념/}).click();
 await expect(page.getByText('AI 핵심 요약')).toBeVisible();await expect(page.getByRole('dialog').getByText('실행 중인 프로그램을 프로세스라고 부른다.')).toBeVisible();await noOverflow(page);
});

test('AI 비서: 일정 제안 확인 전 미저장, 확인 후 일회성 일정 저장 및 재접속',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);
 await page.route('**/api/ai/status',r=>r.fulfill({json:{configured:true,provider:'OpenAI',model:'test-model'}}));
 await page.route('**/api/ai/chat',async r=>{
  expect(r.request().postDataJSON().question).toContain('동아리');
  await r.fulfill({json:{answer:'다음 일정을 등록할까요?',source:'ai',event:{title:'동아리 모임',detail:'학생회관',day:1,time:'14:00',kind:'personal',durationMinutes:60,date:'2027-01-05'}}});
 });
 await go(page,'AI 비서');await expect(page.getByText(/OpenAI 모델 사용 가능/)).toBeVisible();
 await page.getByLabel('AI 질문').fill('1월 5일 오후 2시에 동아리 모임 등록해 줘');await page.getByRole('button',{name:'보내기'}).click();
 await expect(page.getByText('일정 등록 제안')).toBeVisible();
 let s=await page.evaluate(async()=>await(await fetch('/api/session')).json());expect(s.state.events).toHaveLength(0);
 await page.getByRole('button',{name:'일정 등록',exact:true}).click();await expect(page.getByText('일정에 저장됨')).toBeVisible();
 s=await page.evaluate(async()=>await(await fetch('/api/session')).json());expect(s.state.events).toHaveLength(1);expect(s.state.events[0].date).toBe('2027-01-05');
 await page.reload();await go(page,'일정');await expect(page.getByRole('heading',{name:'날짜 지정 일정'})).toBeVisible();await expect(page.getByText('동아리 모임',{exact:true})).toBeVisible();await noOverflow(page);
});

test('AI 오류 시 명시적인 로컬 퀴즈·답변으로 복귀',async({page})=>{
 await setup(page);await page.route('**/api/ai/status',r=>r.fulfill({json:{configured:true,provider:'OpenAI',model:'test-model'}}));
 await page.route('**/api/ai/analyze',r=>r.fulfill({status:429,json:{message:'AI 요청 한도'}}));await page.route('**/api/ai/chat',r=>r.fulfill({status:503,json:{message:'AI 연결 실패'}}));
 await go(page,'강의 노트');await page.getByLabel('빠른 복습 강의 내용').fill('프로세스: 실행 중인 프로그램이다.');await page.getByRole('button',{name:'퀴즈 만들고 시작'}).click();
 await expect(page.getByText(/로컬 방식으로 생성했어요/)).toBeVisible();await expect(page.locator('.quiz-count')).toContainText('1 / 1');
 await go(page,'AI 비서');await page.getByRole('button',{name:'오늘 수업 알려줘'}).click();await expect(page.getByText(/아래는 로컬 답변/)).toBeVisible();await expect(page.locator('.bubble.assistant').last()).toContainText('로컬 답변');
});


test('Gemini 일반 질문: 버튼 선택, 최초 동의, 현재 질문만 전송, 반복 사용',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);let calls=0;
 await page.route('**/api/ai/status',r=>r.fulfill({json:{configured:true,provider:'Gemini',model:'gemini-test',requiresNonSensitiveConsent:true}}));
 await page.route('**/api/ai/chat',async r=>{
  calls++;expect(r.request().postDataJSON()).toEqual({question:'프로세스란?',history:[],allowNonSensitive:true});
  await r.fulfill({json:{answer:'실행 중인 프로그램입니다.',source:'ai',provider:'Gemini',event:null}});
 });
 await go(page,'AI 비서');await expect(page.getByRole('button',{name:'Gemini로 보내기'})).toBeVisible();
 await page.getByRole('button',{name:'오늘 수업 알려줘'}).click();await expect(page.locator('.bubble.assistant').last()).toContainText('로컬 답변');expect(calls).toBe(0);
 await page.getByLabel('AI 질문').fill('프로세스란?');await page.getByRole('button',{name:'Gemini로 보내기'}).click();
 await expect(page.getByRole('dialog').getByText('Gemini 무료 AI 사용')).toBeVisible();expect(calls).toBe(0);
 await page.getByRole('button',{name:'취소하고 로컬 사용'}).click();expect(calls).toBe(0);await expect(page.getByLabel('AI 질문')).toHaveValue('프로세스란?');
 await page.getByRole('button',{name:'Gemini로 보내기'}).click();await page.getByRole('button',{name:/만 18세 이상 · 비민감/}).click();
 await expect(page.locator('.bubble.assistant').last()).toContainText('Gemini');expect(calls).toBe(1);
 await page.getByLabel('AI 질문').fill('프로세스란?');await page.getByRole('button',{name:'Gemini로 보내기'}).click();await expect.poll(()=>calls).toBe(2);
 await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('.bubble.assistant').last()).toContainText('Gemini');await noOverflow(page);
});
test('Gemini 빠른 복습: 버튼 및 동의 선택, 무료 한도 오류는 로컬 복습',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);let calls=0;
 await page.route('**/api/ai/status',r=>r.fulfill({json:{configured:true,provider:'Gemini',model:'gemini-test',requiresNonSensitiveConsent:true}}));
 const content='프로세스: 실행 중인 프로그램이다.';
 await page.route('**/api/ai/analyze',async r=>{
  calls++;expect(r.request().postDataJSON()).toEqual({content,allowNonSensitive:true});
  await r.fulfill({status:429,json:{message:'Gemini 무료 요청 한도'}});
 });
 await go(page,'강의 노트');await expect(page.getByRole('button',{name:'Gemini 퀴즈'})).toBeVisible();
 await page.getByLabel('빠른 복습 강의 내용').fill(content);await page.getByRole('button',{name:'Gemini 퀴즈'}).click();expect(calls).toBe(0);
 await page.getByRole('button',{name:/만 18세 이상 · 비민감/}).click();await expect(page.getByText(/로컬 방식으로 생성했어요/)).toBeVisible();expect(calls).toBe(1);
 await expect(page.locator('.quiz-count')).toContainText('1 / 1');await noOverflow(page);
});
test('노트 편집 버튼 실제 카드 생성과 짧은 제목',async({page})=>{
 await setup(page);await go(page,'강의 노트');await page.getByRole('button',{name:'노트',exact:true}).click();
 await page.getByLabel('강의 내용',{exact:true}).fill('배열은 같은 자료형의 데이터를 연속된 메모리 공간에 저장하는 자료구조이다.');
 await page.getByRole('button',{name:'강의 내용으로 퀴즈 카드 만들기'}).click();
 await expect(page.getByLabel('제목',{exact:true})).toHaveValue('배열 복습');await expect(page.locator('.card-editor')).not.toHaveCount(0);
 await page.getByRole('button',{name:'노트 저장'}).click();await expect(page.getByText('배열 복습',{exact:true})).toBeVisible();
});
test('저장 충돌 409는 최신 상태만 가져오고 변경 재시도는 사용자 선택',async({page})=>{
 await setup(page);await go(page,'강의 노트');
 // Emulate a second tab's concurrent write through the same authenticated session.
 await page.evaluate(async()=>{const s=await(await fetch('/api/session')).json();await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:s.revision,state:{...s.state,weeklyBudget:12345}})});});
 await page.getByRole('button',{name:'노트',exact:true}).click();await page.getByLabel('제목',{exact:true}).fill('충돌 테스트');
 await page.getByLabel('강의 내용',{exact:true}).fill('원주율 | 3.14');await page.getByRole('button',{name:'노트 저장'}).click();
 await expect(page.getByRole('alert')).toContainText('최신 데이터를 불러왔어요');await expect(page.getByRole('dialog')).toBeVisible();
 let s=await page.evaluate(async()=>await(await fetch('/api/session')).json());expect(s.state.notes).toHaveLength(0);expect(s.state.weeklyBudget).toBe(12345);
 await page.getByRole('button',{name:'노트 저장'}).click();await expect(page.getByText('충돌 테스트',{exact:true})).toBeVisible();
 s=await page.evaluate(async()=>await(await fetch('/api/session')).json());expect(s.state.notes).toHaveLength(1);expect(s.state.weeklyBudget).toBe(12345);
});
