import { Sparkles,NotebookPen,CalendarDays,Utensils,School,MapPin,Flame,Plus } from 'lucide-react';
import { PageHeading } from '../components/Layout';
import { NaverMapLink } from '../components/NaverMapLink';
import { cafeteriaQuery,nearbyFoodQuery } from '../data/naverMap';
import { EmptyState } from '../components/EmptyState';
import { localDate,todayDay,totalThisWeek,weekdays,isTodayEvent } from '../data/campus';
import type { CampusEvent,CampusProfile,Expense,Meal,Note,Page,QuizAttempt } from '../types';

export function EventList({events,onEdit}:{events:CampusEvent[];onEdit?:(event:CampusEvent)=>void}){
 return events.length?<div className="events">{events.map(event=><div className="event" key={event.id}><time>{event.kind==='assignment'?'과제':event.time}</time><div className={`event-content ${event.kind}`}><strong>{event.title}</strong><small>{event.kind==='assignment'&&event.dueDate?`마감 ${event.dueDate} · `:event.date?`${event.date} · `:''}{event.detail||`${event.durationMinutes}분`}</small></div>{onEdit&&<button className="text-button" onClick={()=>onEdit(event)} aria-label={event.title+' 수정'}>수정</button>}</div>)}</div>:<p className="muted">등록된 일정이 없어요.</p>;
}

export default function Home({profile,events,notes,meals,attempts,expenses,budget,navigate}:{profile:CampusProfile;events:CampusEvent[];notes:Note[];meals:Meal[];attempts:QuizAttempt[];expenses:Expense[];budget:number;navigate:(p:Page)=>void}){
 const today=events.filter(isTodayEvent),classes=today.filter(e=>e.kind==='class').length;
 const cards=notes.reduce((sum,n)=>sum+n.cards.length,0),xp=attempts.reduce((sum,a)=>sum+a.points,0),money=totalThisWeek(expenses);
 const quick=[{page:'schedule',Icon:CalendarDays,title:'시간표',caption:'수업과 과제 추가'},{page:'notes',Icon:NotebookPen,title:'강의 노트',caption:'강의 내용만 붙여넣기'},{page:'meals',Icon:Utensils,title:'대학생의 한 끼',caption:'오늘 메뉴 바로 추천'},{page:'assistant',Icon:Sparkles,title:'AI 비서',caption:'내 데이터 확인'}] as const;
 return <section><PageHeading title={`${profile.nickname}님, 반가워요.`} subtitle={`${profile.schoolId==='unassigned'?'':profile.schoolName+' '}${profile.department==='미설정'?'':profile.department+' · '}${localDate()} ${weekdays[todayDay()]}요일`}/>
  <div className="brief brief-v3"><div className="brief-content"><span className="brief-label"><Sparkles size={16}/> 오늘의 브리핑</span><h2>{today.length?<>수업 {classes}개,<br/>일정 {today.length}개가 있어요.</>:<>새로운 하루,<br/>무엇부터 시작할까요?</>}</h2><p>{today.length?'등록한 오늘 일정을 확인하고, 복습 카드와 식비를 관리하세요.':'일정과 강의 노트를 추가해서 나만의 대학생활을 시작해 보세요.'}</p><button className="primary magnetic" onClick={()=>navigate('assistant')}>{profile.assistantName}에게 물어보기</button></div><div className="orb" aria-hidden/><div className="brief-orbit" aria-hidden/></div>
  <div className="home-stats"><div><CalendarDays size={19}/><strong>{today.length}</strong><small>오늘 일정</small></div><div><NotebookPen size={19}/><strong>{cards}</strong><small>복습 카드</small></div><div><Flame size={19}/><strong>{xp.toLocaleString()}</strong><small>누적 XP</small></div></div>
  <div className="two"><div><div className="section-heading"><h2>오늘의 일정</h2><button className="text-button" onClick={()=>navigate('schedule')}>전체 보기</button></div><div className="panel">{today.length?<EventList events={today}/>:<EmptyState Icon={CalendarDays} title="오늘 일정이 없어요" action={()=>navigate('schedule')} label="일정 추가"/>}</div></div>
    <div><div className="section-heading"><h2>빠른 실행</h2></div><div className="quick-grid">{quick.map(({page,Icon,title,caption})=><button className="quick-card" key={page} onClick={()=>navigate(page)}><Icon size={24}/><div><strong>{title}</strong><small>{caption}</small></div></button>)}</div></div></div>
  <div className="section-heading"><h2>캠퍼스의 한 끼</h2><button className="text-button" onClick={()=>navigate('meals')}>식비 관리</button></div>
  <div className="home-map-row"><NaverMapLink query={cafeteriaQuery(profile)} label="학식 위치 찾기"/><NaverMapLink query={nearbyFoodQuery(profile)} label="주변 식당 찾기"/></div>
  {meals.length?<div className="home-meals">{meals.slice(0,2).map(m=><button className="panel meal-preview" key={m.id} onClick={()=>navigate('meals')}><span className="meal-preview-icon">{m.locationType==='campus'?<School size={28}/>:<MapPin size={28}/>}</span><div><small>{m.venue}</small><strong>{m.name}</strong><span className="price">{m.price.toLocaleString()}원</span></div></button>)}</div>:<div className="panel"><EmptyState Icon={Utensils} title="오늘 뭐 먹을까요?" detail={budget?`이번 주 식비 ${money.toLocaleString()}원 / ${budget.toLocaleString()}원`:'메뉴를 등록하지 않아도 바로 추천받을 수 있어요.'} action={()=>navigate('meals')} label="메뉴 추천받기"/></div>}
 </section>;
}
