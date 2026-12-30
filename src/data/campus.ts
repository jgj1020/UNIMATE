import { recommendMeal,tasteFromQuestion } from './mealRecommend';
import type { CampusEvent,CampusProfile,Expense,Meal,Note,Weekday } from '../types';

// School choices are conveniences, not an official school/department directory.
export const schools=[
  {id:'unassigned',name:'학교 미설정',area:''},
  {id:'daelim',name:'대림대학교',area:'안양'},
  {id:'dongyang',name:'동양미래대학교',area:'서울 구로'},
  {id:'myongji',name:'명지전문대학',area:'서울 서대문'},
  {id:'induk',name:'인덕대학교',area:'서울 노원'},
  {id:'seoil',name:'서일대학교',area:'서울 중랑'},
  {id:'custom',name:'다른 학교 직접 입력',area:''},
] as const;
export const weekdays=['월','화','수','목','금','토','일'] as const;
export const departmentExamples=['소프트웨어학과','로봇공학과','디자인학과','경영학과','보건계열'];
export function newProfile(nickname:string):CampusProfile{return {nickname,schoolId:'unassigned',schoolName:'학교 미설정',campusArea:'',department:'',grade:'1',assistantName:'유니'};}
export function selectSchool(p:CampusProfile,schoolId:string):CampusProfile{
 const school=schools.find(s=>s.id===schoolId);if(!school)return p;
 return {...p,schoolId,schoolName:schoolId==='custom'?'':school.name,campusArea:school.area,department:''};
}
export function normalizeProfile(p:CampusProfile):CampusProfile{return {...p,nickname:p.nickname.trim(),schoolName:p.schoolName.trim(),campusArea:p.campusArea.trim(),department:p.department.trim()||'미설정',assistantName:p.assistantName.trim()||'유니'};}
export function isValidProfile(p:CampusProfile){return !!(p.nickname.trim()&&p.schoolName.trim());}
export function contextKey(p:CampusProfile){return JSON.stringify([p.schoolId,p.schoolName.trim(),p.department.trim(),p.grade]);}
export function campusKey(p:CampusProfile){return JSON.stringify([p.schoolId,p.schoolName.trim(),p.campusArea.trim()]);}
export function todayDay():Weekday{return ((new Date().getDay()+6)%7) as Weekday;}
export function localDate(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function weekdayOfDate(date:string):Weekday{return ((new Date(date+'T00:00:00Z').getUTCDay()+6)%7) as Weekday;}
export function isTodayEvent(e:CampusEvent){return e.kind!=='assignment'&&(e.date?e.date===localDate():e.day===todayDay());}
export function weekRange(d=new Date()){
 const start=new Date(d.getFullYear(),d.getMonth(),d.getDate());start.setDate(start.getDate()-((start.getDay()+6)%7));
 const end=new Date(start);end.setDate(start.getDate()+6);return [localDate(start),localDate(end)] as const;
}
export function totalThisWeek(expenses:Expense[]){const [start,end]=weekRange();return expenses.filter(e=>e.date>=start&&e.date<=end).reduce((s,e)=>s+e.amount,0);}
export function timeSort(a:CampusEvent,b:CampusEvent){return a.day-b.day||a.time.localeCompare(b.time);}
export function answerLocal(question:string,profile:CampusProfile,events:CampusEvent[],meals:Meal[],notes:Note[],budget:number,expenses:Expense[]){
 if(/수업|일정|시간표/.test(question)){
  const today=events.filter(isTodayEvent).sort(timeSort);
  return today.length?`오늘 등록한 일정은 ${today.map(e=>e.time+' '+e.title).join(', ')}입니다.`:'오늘 등록된 일정이 없어요. 일정 화면에서 수업을 추가하면 알려드릴게요.';
 }
 if(/점심|먹|식사|학식|한 끼/.test(question)){
  const remaining=budget>0?Math.max(0,budget-totalThisWeek(expenses)):null;
  const pick=recommendMeal(meals,tasteFromQuestion(question),remaining,[]);
  if(pick.source==='saved'&&pick.meal)return `직접 등록한 메뉴 중 ${pick.meal.venue}의 ${pick.name}(${pick.meal.price.toLocaleString()}원)을 추천해요. ${remaining===null?'':`이번 주 남은 식비는 ${remaining.toLocaleString()}원이에요.`}`;
  return `오늘은 ${pick.name} 어때요? ${pick.description} 일반 메뉴 아이디어라 실제 학교 근처 판매 여부와 가격은 확인되지 않았어요.`;
 }
 if(/복습|공부|강의|노트|퀴즈/.test(question)){
  return notes.length?`저장한 노트 ${notes.length}개가 있어요. 추천 복습: ${notes.slice(0,3).map(n=>'「'+(n.title.length>30?n.title.slice(0,29)+'…':n.title)+'」').join(', ')}. 복습 카드 총 ${notes.reduce((n,x)=>n+x.cards.length,0)}개예요.`:'저장된 강의 노트가 없어요. 노트 화면에서 직접 입력해 주세요.';
 }
 return '현재 답변은 로컬 데이터 도우미가 제공했어요. 저장한 일정·식사·노트에 대해 알려줄 수 있어요. 일반 지식 질문은 Gemini 모드를 사용해 주세요(설정된 경우).';
}
