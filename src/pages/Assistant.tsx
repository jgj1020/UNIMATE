import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Mic,Send,Sparkles } from 'lucide-react';
import { PageHeading } from '../components/Layout';
import { Modal } from '../components/Modal';
import { answerLocal } from '../data/campus';
import type { CampusEvent,CampusProfile,Expense,Meal,Message,Note } from '../types';

const prompts=['오늘 수업 알려줘','점심 뭐 먹지?','복습할 노트 알려줘'];
export default function Assistant({profile,events,meals,notes,budget,expenses,messages,setMessages}:{profile:CampusProfile;events:CampusEvent[];meals:Meal[];notes:Note[];budget:number;expenses:Expense[];messages:Message[];setMessages:(v:Message[])=>void}){
 const [input,setInput]=useState(''),[voice,setVoice]=useState(false);const end=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(messages.length>1)end.current?.scrollIntoView({block:'nearest'});},[messages]);
 function say(text:string){const q=text.trim();if(!q)return;setMessages([...messages,{id:crypto.randomUUID(),role:'user',text:q},{id:crypto.randomUUID(),role:'assistant',text:answerLocal(q,profile,events,meals,notes,budget,expenses)}]);setInput('');}
 return <section><PageHeading title={`AI 비서, ${profile.assistantName}`} subtitle="내가 직접 등록한 대학생활 데이터에 질문해요."/><div className="assistant-showcase"><div className="ai-wave-orb" aria-hidden><span/><span/><span/><Sparkles size={35}/></div><div><strong>{profile.assistantName}</strong><p>로컬 데이터 도우미 · AI 모델 미연결</p></div></div>
 <div className="chat"><div className="messages" aria-live="polite">{messages.map(m=><div key={m.id} className={`bubble ${m.role}`}>{m.text}</div>)}<div ref={end}/></div><div className="chips">{prompts.map(p=><button className="chip" key={p} onClick={()=>say(p)}>{p}</button>)}</div>
 <form className="composer" onSubmit={(e:FormEvent)=>{e.preventDefault();say(input);}}><input aria-label="AI 질문" value={input} onChange={e=>setInput(e.target.value)} placeholder={profile.assistantName+'에게 질문하기'} maxLength={500}/><button type="button" className="secondary icon-btn" aria-label="음성 호출 안내" onClick={()=>setVoice(true)}><Mic size={20}/></button><button className="primary icon-btn" aria-label="보내기" disabled={!input.trim()}><Send size={20}/></button></form></div>
 {voice&&<Modal title={`“${profile.assistantName}야”라고 부르기`} onClose={()=>setVoice(false)}><div className="voice-orb"><Sparkles size={42}/></div><p>음성 호출과 마이크 인식은 네이티브 앱에서 연결할 예정이에요. 현재는 입력한 데이터 기반의 텍스트 도우미만 작동합니다.</p><button className="primary full" onClick={()=>setVoice(false)}>확인</button></Modal>}</section>;
}
