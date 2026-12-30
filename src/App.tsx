import { useEffect,useRef,useState } from 'react';
import { CheckCircle2,AlertCircle } from 'lucide-react';
import { Layout,BrandIcon } from './components/Layout';
import { useSpringFeedback } from './components/useSpringFeedback';
import CampusSettings from './components/CampusSettings';
import Login from './pages/Login';
import Home from './pages/Home';
import Schedule from './pages/Schedule';
import Assistant from './pages/Assistant';
import Notes from './pages/Notes';
import Meals from './pages/Meals';
import Profile from './pages/Profile';
import { campusKey,contextKey,newProfile,timeSort } from './data/campus';
import { api } from './data/api';
import type { CampusProfile,Page,Message,Session,Mutate } from './types';

const welcome=():Message[]=>[{id:'welcome',role:'assistant',text:'안녕하세요! 직접 등록한 일정, 메뉴, 강의 노트를 바탕으로 도와드릴게요.'}];
export default function App(){
 useSpringFeedback();
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[page,setPage]=useState<Page>('home');
 const [messages,setMessages]=useState<Message[]>(welcome);
 const [toast,setToast]=useState<{text:string;error:boolean}|null>(null);
 const ref=useRef<Session|null>(null), queue=useRef<Promise<unknown>>(Promise.resolve()),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function setRecord(s:Session|null){ref.current=s;setSession(s);}
 function notify(text:string,error=false){setToast({text,error});if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(null),3600);}
 const navigate=(next:Page)=>{setPage(next);window.scrollTo({top:0,behavior:'instant'});};
 useEffect(()=>{let live=true;api.session().then(s=>{if(live)setRecord(s);}).catch(e=>{if(live)setLoadError(e.message||'서버 연결 실패');}).finally(()=>{if(live)setLoading(false)});return()=>{live=false;};},[]);
 const mutate:Mutate=(update,message)=>{
  const task=queue.current.then(async()=>{
   const current=ref.current;if(!current)return false;
   try{const saved=await api.save(update(current.state),current.revision);setRecord(saved);if(message)notify(message);return true;}
   catch(e){notify(e instanceof Error?e.message:'저장 실패',true);return false;}
  });queue.current=task;return task;
 };
 async function applyProfile(profile:CampusProfile){const old=ref.current?.state.profile;const success=await mutate(s=>{
   if(!old)return {...s,profile};
   const firstSchool=old.schoolId==='unassigned'&&profile.schoolId!=='unassigned';
   const firstDept=old.schoolId===profile.schoolId&&old.department==='미설정'&&profile.department!=='미설정';
   if(!firstSchool&&!firstDept)return {...s,profile};
   const move=<T extends {scope:string}>(items:T[],from:string,to:string)=>items.map(x=>x.scope===from?{...x,scope:to}:x);
   return {...s,profile,events:move(s.events,contextKey(old),contextKey(profile)),notes:move(s.notes,contextKey(old),contextKey(profile)),attempts:move(s.attempts,contextKey(old),contextKey(profile)),meals:firstSchool?move(s.meals,campusKey(old),campusKey(profile)):s.meals,expenses:firstSchool?move(s.expenses,campusKey(old),campusKey(profile)):s.expenses};
  },'학교 설정을 저장했어요.');if(success){if(!old||contextKey(old)!==contextKey(profile)||campusKey(old)!==campusKey(profile))setMessages(welcome());navigate('home');}return success;}
 async function logout(){try{await queue.current;await api.logout();setRecord(null);setMessages(welcome());navigate('home');notify('로그아웃했어요.');}catch(e){notify(e instanceof Error?e.message:'로그아웃 실패',true);}}
 if(loading)return <div className="loading-screen"><span className="loading-orbit"><BrandIcon/></span><h1>unimate.</h1><p>대학생활을 준비하고 있어요.</p></div>;
 if(loadError)return <div className="loading-screen"><AlertCircle size={36}/><h1>서버에 연결하지 못했어요.</h1><p>{loadError}</p><button className="primary" onClick={()=>window.location.reload()}>다시 시도</button></div>;
 if(!session)return <Login onLogin={s=>{setRecord(s);setMessages(welcome());navigate('home');}}/>;
 const state=session.state;
 const toastView=toast&&<div role={toast.error?'alert':'status'} className={`toast-v3 ${toast.error?'error':''}`}>{toast.error?<AlertCircle size={21}/>:<CheckCircle2 size={21}/>}<span>{toast.text}</span></div>;
 if(!state.profile)return <><CampusSettings initial={newProfile(session.account.name)} onboarding onSave={applyProfile} onCancel={logout}/>{toastView}</>;
 const profile=state.profile;
 const scope=contextKey(profile),mealScope=campusKey(profile);
 const events=state.events.filter(e=>e.scope===scope).sort(timeSort),notes=state.notes.filter(n=>n.scope===scope),meals=state.meals.filter(m=>m.scope===mealScope),expenses=state.expenses,attempts=state.attempts.filter(a=>a.scope===scope);
 return <><div className="ambient-v3" aria-hidden><i/><i/><i/></div><Layout page={page} navigate={navigate} logout={logout} profile={profile}>
   <div className="route-enter" key={page}>
    {page==='home'&&<Home profile={profile} events={events} notes={notes} meals={meals} attempts={attempts} expenses={expenses} budget={state.weeklyBudget} navigate={navigate}/>}
    {page==='schedule'&&<Schedule profile={profile} events={events} scope={scope} mutate={mutate}/>}
    {page==='assistant'&&<Assistant profile={profile} events={events} meals={meals} notes={notes} budget={state.weeklyBudget} expenses={expenses} messages={messages} setMessages={setMessages} scope={scope} mutate={mutate}/>}
    {page==='notes'&&<Notes profile={profile} notes={notes} attempts={attempts} scope={scope} mutate={mutate}/>}
    {page==='meals'&&<Meals profile={profile} meals={meals} expenses={expenses} scope={mealScope} favorites={state.favorites} budget={state.weeklyBudget} mealTaste={state.mealTaste} mutate={mutate}/>}
    {page==='profile'&&<Profile profile={profile} account={session.account} onSave={applyProfile} logout={logout}/>}
   </div></Layout>{toastView}</>;
}
