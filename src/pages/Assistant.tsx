import { useEffect,useRef,useState,type FormEvent } from 'react';
import { CalendarPlus,Mic,Send,Sparkles } from 'lucide-react';
import { PageHeading } from '../components/Layout';
import { Modal } from '../components/Modal';
import { answerLocal,weekdays } from '../data/campus';
import { api } from '../data/api';
import { useAiStatus,aiErrorMessage } from '../data/ai';
import type { CampusEvent,CampusProfile,Expense,Meal,Message,Mutate,Note } from '../types';

const prompts=['오늘 수업 알려줘','점심 뭐 먹지?','복습할 노트 알려줘'];
export default function Assistant({profile,events,meals,notes,budget,expenses,messages,setMessages,scope,mutate,authorizeGemini}:{profile:CampusProfile;events:CampusEvent[];meals:Meal[];notes:Note[];budget:number;expenses:Expense[];messages:Message[];setMessages:(v:Message[])=>void;scope:string;mutate:Mutate;authorizeGemini:()=>Promise<boolean>}){
 const [input,setInput]=useState(''),[voice,setVoice]=useState(false),[pending,setPending]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[lastFailed,setLastFailed]=useState('');
 const end=useRef<HTMLDivElement>(null),active=useRef(true),busy=useRef(false);const status=useAiStatus(),gemini=status?.provider==='Gemini';
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{if(messages.length>1)end.current?.scrollIntoView({block:'nearest'});},[messages,pending]);
 async function say(text:string,requestGemini=false){
  const q=text.trim();if(!q||busy.current||!status)return;
  const useGemini=gemini&&status.configured&&requestGemini;
  busy.current=true;
  if(useGemini&&(!await authorizeGemini()||!active.current)){busy.current=false;return;}
  setPending(true);setError('');setLastFailed('');setInput('');
  const conversation:Message[]=[...messages,{id:crypto.randomUUID(),role:'user',text:q}];
  setMessages(conversation);
  try{
   let answer:Message;
   if(status.configured&&(!gemini||useGemini)){
    const r=await api.assistant(q,gemini?[]:messages.filter(m=>m.id!=='welcome'),useGemini);
    answer={id:crypto.randomUUID(),role:'assistant',text:r.answer,source:'ai',provider:r.provider||status.provider,event:r.event??undefined,warning:r.warning};
   }else answer={id:crypto.randomUUID(),role:'assistant',text:answerLocal(q,profile,events,meals,notes,budget,expenses),source:'local'};
   if(active.current)setMessages([...conversation,answer]);
  }catch(e){
   if(active.current){setLastFailed(q);setMessages([...conversation,{id:crypto.randomUUID(),role:'assistant',text:answerLocal(q,profile,events,meals,notes,budget,expenses),source:'local',warning:aiErrorMessage(e)+' · 아래는 로컬 답변이에요.'}]);}
  }finally{busy.current=false;if(active.current)setPending(false);}
 }
 async function confirm(m:Message){
  if(!m.event||m.eventStatus||busy.current||saving)return;
  busy.current=true;setSaving(true);setError('');
  try{
   const event:CampusEvent={...m.event,id:crypto.randomUUID(),scope};
   const ok=await mutate(s=>({...s,events:[...s.events,event]}),'AI 일정이 저장됐어요.');
   if(active.current){if(ok)setMessages(messages.map(x=>x.id===m.id?{...x,eventStatus:'saved'}:x));else setError('일정을 저장하지 못했어요. 다시 시도해 주세요.');}
  }finally{busy.current=false;if(active.current)setSaving(false);}
 }
 return <section><PageHeading title={`AI 비서, ${profile.assistantName}`} subtitle="내 일정, 강의 노트, 식사 기록을 함께 관리해요."/><div className="assistant-showcase"><div className="ai-wave-orb" aria-hidden><span/><span/><span/><Sparkles size={35}/></div><div><strong>{profile.assistantName}</strong><p>{!status?'AI 설정 확인 중…':status.configured?(gemini?'Gemini 무료 AI · 일반 질문에 선택 사용':'OpenAI 모델 사용 가능 · 요청 시 연결'):'로컬 데이터 도우미 · AI 키 미설정'}</p></div></div>
 {status?.configured&&!gemini&&<p className="ai-privacy">질문과 현재 학교의 관련 일정·노트 제목/요약·저장 메뉴·남은 식비를 OpenAI API로 전송해요. 민감한 정보는 입력하지 마세요.</p>}
 {status?.configured&&gemini&&<p className="ai-privacy">내 일정·노트·식비는 로컬에서 확인하고, Gemini는 현재 입력한 일반 질문만 전송해요.</p>}
 <div className="chat"><div className="messages" aria-live="polite">{messages.map(m=><div key={m.id} className={`bubble ${m.role}`}>{m.source&&<small className="ai-source">{m.source==='ai'?(m.provider||'OpenAI'):'로컬 답변'}</small>}{m.warning&&<p className="ai-response-warning" role="status">{m.warning}</p>}{m.text}{m.event&&<div className="ai-event"><strong><CalendarPlus size={16}/> 일정 등록 제안</strong><b>{m.event.title}</b><span>{m.event.kind==='assignment'?`마감 ${m.event.dueDate} ${m.event.time}`:`${m.event.date||'매주 '+weekdays[m.event.day]+'요일'} ${m.event.time} · ${m.event.durationMinutes}분`}</span>{m.event.detail&&<span>{m.event.detail}</span>}{m.eventStatus?<small>{m.eventStatus==='saved'?'일정에 저장됨':'취소됨'}</small>:<div className="ai-event-actions"><button className="primary" disabled={pending||saving} onClick={()=>void confirm(m)}>일정 등록</button><button className="secondary" disabled={pending||saving} onClick={()=>setMessages(messages.map(x=>x.id===m.id?{...x,eventStatus:'dismissed'}:x))}>취소</button></div>}</div>}</div>)}{pending&&<div className="bubble assistant ai-thinking"><span/><span/><span/><small>답변 생성 중</small></div>}<div ref={end}/></div>
 {error&&<p className="form-error" role="status">{error}</p>}<div className="chips">{[...prompts,...(status?.configured&&!gemini?['매주 월요일 10시 전공 수업 등록해 줘']:[])].map(p=><button className="chip" disabled={!status||pending||saving} key={p} onClick={()=>void say(p)}>{p}</button>)}</div>
 {lastFailed&&<button type="button" className="secondary ai-retry" disabled={pending||saving} onClick={()=>{setInput(lastFailed);setLastFailed('');}}>질문 다시 입력</button>}
 {status?.configured&&gemini&&<p className="ai-privacy ai-send-hint">일반 질문은 Gemini로, 내 기록은 로컬로 보내세요. Gemini에는 만 18세 이상·개인정보와 기밀 없는 내용만 전송하며 서비스 개선에 이용될 수 있어요.</p>}
 <form className="composer" onSubmit={(e:FormEvent)=>{e.preventDefault();void say(input);}}><input aria-label="AI 질문" value={input} onChange={e=>setInput(e.target.value)} placeholder={profile.assistantName+'에게 질문하기'} maxLength={500} disabled={pending||saving}/><button type="button" className="secondary icon-btn" aria-label="음성 호출 안내" onClick={()=>setVoice(true)}><Mic size={20}/></button>{!(status?.configured&&gemini)&&<button className="primary icon-btn" aria-label="보내기" disabled={!input.trim()||!status||pending||saving}><Send size={20}/></button>}</form>
 {status?.configured&&gemini&&<div className="ai-action-row chat-actions"><button type="button" className="secondary" disabled={!input.trim()||pending||saving} onClick={()=>void say(input)}>로컬로 보내기 <Send size={16}/></button><button type="button" className="primary magnetic" disabled={!input.trim()||pending||saving} onClick={()=>void say(input,true)}><Sparkles size={17}/> Gemini로 보내기</button></div>}</div>
 {voice&&<Modal title={`“${profile.assistantName}야”라고 부르기`} onClose={()=>setVoice(false)}><div className="voice-orb"><Sparkles size={42}/></div><p>음성 호출과 마이크 인식은 네이티브 앱에서 연결할 예정이에요. 현재는 텍스트 질문만 지원합니다.</p><button className="primary full" onClick={()=>setVoice(false)}>확인</button></Modal>}</section>;
}
