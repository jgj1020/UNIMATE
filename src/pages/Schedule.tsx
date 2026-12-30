import { useState,type FormEvent } from 'react';
import { CalendarDays,Plus,Trash2 } from 'lucide-react';
import { EventList } from './Home';
import { PageHeading } from '../components/Layout';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { localDate,todayDay,weekdays,weekdayOfDate } from '../data/campus';
import type { CampusEvent,CampusProfile,Mutate,Weekday } from '../types';

const kinds=[{id:'class',name:'수업'},{id:'break',name:'공강'},{id:'personal',name:'개인 일정'},{id:'assignment',name:'과제'}] as const;
function blank(scope:string,day:Weekday):CampusEvent{return {id:crypto.randomUUID(),scope,day,time:'09:00',title:'',detail:'',kind:'class',durationMinutes:60};}
export default function Schedule({events,profile,scope,mutate}:{events:CampusEvent[];profile:CampusProfile;scope:string;mutate:Mutate}){
 const [day,setDay]=useState<Weekday>(todayDay()),[draft,setDraft]=useState<CampusEvent|null>(null),[saving,setSaving]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
 const edit=(event:CampusEvent)=>{setDraft({...event});setConfirmDelete(false);};const newEvent=()=>edit(blank(scope,day));
 function patch<K extends keyof CampusEvent>(key:K,value:CampusEvent[K]){setDraft(p=>p?{...p,[key]:value}:null);}
 async function save(e:FormEvent){e.preventDefault();if(!draft||!draft.title.trim()||saving)return;setSaving(true);const v={...draft,title:draft.title.trim(),detail:draft.detail.trim(),dueDate:draft.kind==='assignment'?draft.dueDate:undefined,date:draft.kind==='assignment'?undefined:draft.date,day:draft.kind==='assignment'&&draft.dueDate?weekdayOfDate(draft.dueDate):draft.date?weekdayOfDate(draft.date):draft.day};
  const ok=await mutate(s=>({...s,events:[...s.events.filter(x=>x.id!==v.id),v]}),'일정을 저장했어요.');setSaving(false);if(ok){setDay(v.day);setDraft(null);}
 }
 async function remove(){if(!draft||saving)return;setSaving(true);const ok=await mutate(s=>({...s,events:s.events.filter(x=>x.id!==draft.id)}),'일정을 삭제했어요.');setSaving(false);if(ok)setDraft(null);}
 const daily=events.filter(e=>e.day===day&&e.kind!=='assignment'&&!e.date),dated=events.filter(e=>e.kind!=='assignment'&&e.date).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.time.localeCompare(b.time)),assignments=events.filter(e=>e.kind==='assignment');
 return <section><PageHeading title="시간표" subtitle={`${profile.department} · 직접 등록한 일정`} action={<button className="primary magnetic" onClick={newEvent}><Plus size={18}/> 일정</button>}/>
 <div className="chips week">{weekdays.map((d,i)=><button key={d} className={`chip ${day===i?'selected':''}`} aria-pressed={day===i} onClick={()=>setDay(i as Weekday)}>{d}</button>)}</div>
 <div className="panel route-enter" key={day}>{daily.length?<EventList events={daily} onEdit={edit}/>:<EmptyState Icon={CalendarDays} title={weekdays[day]+'요일 일정이 없어요'} detail="수업, 공강, 개인 일정을 추가할 수 있어요." action={newEvent} label="첫 일정 등록"/>}</div>
 {dated.length>0&&<><div className="section-heading"><h2>날짜 지정 일정</h2></div><div className="panel"><EventList events={dated} onEdit={edit}/></div></>}
 <div className="section-heading"><h2>과제</h2><button className="text-button" onClick={()=>edit({...blank(scope,day),kind:'assignment',dueDate:localDate()})}>과제 추가</button></div>
 <div className="panel">{assignments.length?<EventList events={[...assignments].sort((a,b)=>(a.dueDate||'').localeCompare(b.dueDate||''))} onEdit={edit}/>:<EmptyState Icon={CalendarDays} title="등록된 과제가 없어요"/>}</div>
 {draft&&<Modal title={events.some(e=>e.id===draft.id)?'일정 수정':'일정 등록'} onClose={()=>!saving&&setDraft(null)}><form className="stack-form" onSubmit={save}><label htmlFor="kind">종류</label><select id="kind" value={draft.kind} onChange={e=>{const kind=e.target.value as CampusEvent['kind'];setDraft(p=>p?{...p,kind,date:kind==='assignment'?undefined:p.date,dueDate:kind==='assignment'?(p.dueDate||localDate()):undefined}:null);}}>{kinds.map(k=><option key={k.id} value={k.id}>{k.name}</option>)}</select>
 <label htmlFor="title">일정 이름</label><input id="title" value={draft.title} onChange={e=>patch('title',e.target.value)} required maxLength={100} placeholder="수업이나 일정 이름"/>
 {draft.kind==='assignment'?<><label htmlFor="due">마감일</label><input id="due" type="date" value={draft.dueDate||localDate()} onChange={e=>patch('dueDate',e.target.value)} required/></>:<><label htmlFor="repeat">일정 반복</label><select id="repeat" value={draft.date?'once':'weekly'} onChange={e=>setDraft(p=>p?{...p,date:e.target.value==='once'?localDate():undefined,day:e.target.value==='once'?todayDay():p.day}:null)}><option value="weekly">매주 반복</option><option value="once">한 번만</option></select>{draft.date&&<><label htmlFor="eventDate">날짜</label><input id="eventDate" type="date" required value={draft.date} onChange={e=>{if(e.target.value)setDraft(p=>p?{...p,date:e.target.value,day:weekdayOfDate(e.target.value)}:null);}}/></>}<div className="form-two"><div><label htmlFor="day">요일</label><select id="day" disabled={!!draft.date} value={draft.day} onChange={e=>patch('day',Number(e.target.value) as Weekday)}>{weekdays.map((w,i)=><option key={w} value={i}>{w}요일</option>)}</select></div><div><label htmlFor="time">시작 시간</label><input id="time" type="time" value={draft.time} onChange={e=>patch('time',e.target.value)} required/></div></div><label htmlFor="duration">소요 시간 (분)</label><input id="duration" type="number" min={1} max={1440} value={draft.durationMinutes} onChange={e=>patch('durationMinutes',e.target.valueAsNumber)} required/></>}
 <label htmlFor="detail">강의실 / 메모</label><textarea id="detail" value={draft.detail} onChange={e=>patch('detail',e.target.value)} maxLength={500} placeholder="필요한 내용을 입력해 주세요." rows={3}/><button className="primary full" disabled={saving}>{saving?'저장 중...':'저장'}</button>
 {events.some(e=>e.id===draft.id)&&<button type="button" className="secondary danger-text" onClick={()=>confirmDelete?remove():setConfirmDelete(true)} disabled={saving}><Trash2 size={17}/>{confirmDelete?'삭제 확인':'삭제'}</button>}</form></Modal>}
 </section>;
}
