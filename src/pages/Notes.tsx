import { useEffect,useRef,useState,type FormEvent } from 'react';
import { FileText,Mic,Sparkles,Upload,Plus,Flame,Play,Trash2,BookOpen,Layers,ArrowRight } from 'lucide-react';
import { PageHeading } from '../components/Layout';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import QuizGame from '../components/QuizGame';
import { normalizeAnswer } from '../data/quiz';
import { prepareLecture,useAiStatus } from '../data/ai';
import type { CampusProfile,Mutate,Note,QuizAttempt,StudyCard } from '../types';

function emptyNote(scope:string):Note{return {id:crypto.randomUUID(),scope,title:'',subject:'',content:'',cards:[],updatedAt:new Date().toISOString()};}
export default function Notes({profile,notes,attempts,scope,mutate,authorizeGemini}:{profile:CampusProfile;notes:Note[];attempts:QuizAttempt[];scope:string;mutate:Mutate;authorizeGemini:()=>Promise<boolean>}){
 const file=useRef<HTMLInputElement>(null),[draft,setDraft]=useState<Note|null>(null),[quiz,setQuiz]=useState<StudyCard[]|null>(null),[record,setRecord]=useState(false),[saving,setSaving]=useState(false),[confirmDelete,setConfirmDelete]=useState(false),[message,setMessage]=useState(''),[starting,setStarting]=useState(false),[quickText,setQuickText]=useState('');
 const status=useAiStatus(),gemini=status?.provider==='Gemini',active=useRef(true),busy=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const cards=notes.flatMap(n=>n.cards),canQuiz=notes.some(n=>n.cards.length>0||n.content.trim().length>0),xp=attempts.reduce((a,b)=>a+b.points,0),best=attempts.reduce((a,b)=>Math.max(a,b.bestStreak),0);
 function edit(n:Note){setDraft({...n,cards:n.cards.map(c=>({...c}))});setConfirmDelete(false);setMessage('');}
 function patch<K extends keyof Note>(key:K,value:Note[K]){setDraft(p=>p?{...p,[key]:value,...(key==='content'&&p.content!==value?{summary:undefined,generationSource:undefined,cards:p.cards.map(c=>({...c,evidence:undefined}))}:{})}:null);}
 function patchCard(id:string,field:'question'|'answer',value:string){setDraft(p=>p?{...p,cards:p.cards.map(c=>c.id===id?{...c,[field]:value,evidence:undefined}:c)}:null);}
 async function parseCards(requestGemini=false){
  if(!draft||busy.current||!status||!draft.content.trim())return;
  busy.current=true;
  if(gemini&&requestGemini&&(!await authorizeGemini()||!active.current)){busy.current=false;return;}
  setStarting(true);setMessage('');
  try{
   const result=await prepareLecture(draft.content,status.configured&&(!gemini||requestGemini),gemini&&requestGemini);
   
   if(!active.current)return;
   const existing=new Set(draft.cards.map(c=>normalizeAnswer(c.question)+'\u0000'+normalizeAnswer(c.answer)));
   const additions=result.cards.filter(c=>!existing.has(normalizeAnswer(c.question)+'\u0000'+normalizeAnswer(c.answer))).slice(0,Math.max(0,200-draft.cards.length));
   setDraft(p=>p?{...p,title:p.title.trim()?p.title:result.title,cards:[...p.cards,...additions],summary:result.summary??p.summary,generationSource:result.source}:null);
   setMessage([result.warning,additions.length?`${additions.length}개의 ${result.source==='ai'?'AI':'로컬'} 카드가 추가됐어요.`:'추가할 카드가 없어요. 강의 내용을 보충하거나 직접 카드를 추가해 주세요.'].filter(Boolean).join(' '));
  }finally{busy.current=false;if(active.current)setStarting(false);}
 }
 async function importText(f?:File){
  if(!f)return;
  if(!f.name.toLowerCase().endsWith('.txt')||f.size>100000){setMessage('100KB 이하의 TXT 파일만 읽을 수 있어요.');return;}
  try{const content=(await f.text()).slice(0,20000);edit({...emptyNote(scope),title:f.name.replace(/\.txt$/i,'').slice(0,120),content});}catch{setMessage('파일을 읽지 못했어요.');}finally{if(file.current)file.current.value='';}
 }
 async function save(e:FormEvent){
  e.preventDefault();if(!draft||saving||busy.current||!status)return;
  if(!draft.title.trim()||draft.cards.some(c=>!c.question.trim()||!c.answer.trim())){setMessage('제목과 복습 카드의 질문·정답을 모두 입력해 주세요.');return;}
  busy.current=true;setSaving(true);
  try{
   const result=!draft.cards.length&&draft.content.trim()?await prepareLecture(draft.content,status.configured&&!gemini):null;
   
   if(!active.current)return;
   const generated=result?.cards??draft.cards;
   const value={...draft,title:draft.title.trim(),subject:draft.subject.trim(),summary:result?.summary??draft.summary,generationSource:result?.source??draft.generationSource,cards:generated.map(c=>({...c,question:c.question.trim(),answer:c.answer.trim()})),updatedAt:new Date().toISOString()};
   const ok=await mutate(s=>({...s,notes:[value,...s.notes.filter(n=>n.id!==value.id)]}),generated.length>draft.cards.length?`노트와 복습 카드 ${generated.length}개를 저장했어요.`:'강의 노트를 저장했어요.');
   if(active.current&&ok){setDraft(null);setMessage(result?.warning||'');}
  }finally{busy.current=false;if(active.current)setSaving(false);}
 }
 async function quickStart(requestGemini=false){
  if(busy.current||!quickText.trim()||!status)return;
  busy.current=true;
  if(gemini&&requestGemini&&(!await authorizeGemini()||!active.current)){busy.current=false;return;}
  setStarting(true);setMessage('');
  try{
   const content=quickText.trim(),result=await prepareLecture(content,status.configured&&(!gemini||requestGemini),gemini&&requestGemini);
   
   if(!active.current)return;
   if(!result.cards.length){setMessage(result.warning||'문제를 만들 수 있는 설명이나 질문을 조금 더 입력해 주세요.');return;}
   const note:Note={...emptyNote(scope),title:result.title,content,cards:result.cards,summary:result.summary,generationSource:result.source};
   const ok=await mutate(s=>({...s,notes:[note,...s.notes]}),`노트와 복습 카드 ${result.cards.length}개를 저장했어요.`);
   if(!active.current)return;
   if(ok){setQuickText('');setMessage(result.warning||'');setQuiz(result.cards);}else setMessage('노트 저장에 실패했어요. 다시 시도해 주세요.');
  }finally{busy.current=false;if(active.current)setStarting(false);}
 }
 async function startQuiz(selected:Note[]){
  if(busy.current||!status)return;
  busy.current=true;setStarting(true);setMessage('');
  try{
   const prepared:Note[]=[],warnings:string[]=[];
   for(const n of selected){
    if(!active.current)return;
    if(n.cards.length||!n.content.trim()){prepared.push(n);continue;}
    const result=await prepareLecture(n.content,status.configured&&!gemini);
    prepared.push(result.cards.length?{...n,cards:result.cards,summary:result.summary??n.summary,generationSource:result.source,updatedAt:new Date().toISOString()}:n);
    if(result.warning)warnings.push(result.warning);
   }
   if(!active.current)return;
   const all=prepared.flatMap(n=>n.cards);
   if(!all.length){setMessage(warnings[0]||'퀴즈를 만들 수 있는 강의 내용이 부족해요. 노트에서 설명을 입력하거나 복습 카드를 추가해 주세요.');return;}
   const changed=prepared.filter((n,i)=>n!==selected[i]&&n.cards.length>0);
   if(changed.length){const byId=new Map(changed.map(n=>[n.id,n]));const ok=await mutate(s=>({...s,notes:s.notes.map(n=>byId.get(n.id)||n)}),`복습 카드 ${changed.reduce((sum,n)=>sum+n.cards.length,0)}개를 만들었어요.`);if(!ok){if(active.current)setMessage('복습 카드를 저장하지 못했어요. 다시 시도해 주세요.');return;}}
   if(active.current){setMessage(warnings[0]||'');setQuiz(all);}
  }finally{busy.current=false;if(active.current)setStarting(false);}
 }
 async function remove(){if(!draft||saving||busy.current)return;setSaving(true);const ok=await mutate(s=>({...s,notes:s.notes.filter(n=>n.id!==draft.id)}),'노트를 삭제했어요.');setSaving(false);if(ok)setDraft(null);}
 if(quiz)return <>{message&&<p role="status" className="ai-privacy">{message}</p>}<QuizGame cards={quiz} scope={scope} onExit={()=>setQuiz(null)} onFinish={attempt=>mutate(s=>({...s,attempts:[attempt,...s.attempts].slice(0,500)}),'복습 결과를 저장했어요.')}/></>;
 return <section><PageHeading title="강의 노트" subtitle="강의 내용만 넣고 바로 복습하세요." action={<button className="primary magnetic" onClick={()=>edit(emptyNote(scope))}><Plus size={18}/> 노트</button>}/>
 <form className="instant-quiz glow-panel" onSubmit={e=>{e.preventDefault();void quickStart();}}>
   <div className="instant-header"><span className="instant-icon"><Sparkles size={23}/></span><div><h2>바로 복습하기</h2><p>{status?.configured?'AI가 핵심 요약과 원문 근거가 있는 문제를 만들어요.':'내용을 붙여넣으면 노트 제목과 문제를 만들어요.'}</p></div></div>
   <small className="ai-source">{!status?'AI 설정 확인 중…':status.configured?(gemini?'Gemini 무료 AI 또는 로컬 추출':'OpenAI 분석 · 모델 연결은 요청 시 확인'):'로컬 자동 추출 · AI 키 미설정'}</small>{status?.configured&&!gemini&&<p className="ai-privacy">AI 분석을 실행하면 입력한 강의 내용이 OpenAI API로 전송돼요. 민감한 정보는 입력하지 마세요.</p>}<textarea disabled={starting} aria-label="빠른 복습 강의 내용" rows={5} maxLength={20000} value={quickText} onChange={e=>{setQuickText(e.target.value);}} placeholder="여기에 강의 내용을 붙여넣으세요." />
   {status?.configured&&gemini?<><p className="ai-privacy">Gemini에는 만 18세 이상·개인정보와 기밀 없는 강의만 전송하세요. 입력은 Google 서비스 개선에 이용될 수 있어요.</p><div className="ai-action-row"><button type="submit" className="secondary" disabled={!quickText.trim()||starting}>{starting?'문제 만드는 중...':'로컬 퀴즈'}</button><button type="button" className="primary magnetic" disabled={!quickText.trim()||starting} onClick={()=>void quickStart(true)}><Sparkles size={17}/> Gemini 퀴즈</button></div></>:<button className="primary full magnetic" disabled={!quickText.trim()||starting||!status}>{starting?'문제 만드는 중...':'퀴즈 만들고 시작'} <ArrowRight size={19}/></button>}
 </form>
 <div className="study-hero"><div><span className="study-tag"><Flame size={16}/> 나의 복습 기록</span><h2>오늘은 얼마나<br/>기억하고 있나요?</h2><p>강의 내용만 저장해도 복습 문제를 만들 수 있어요.</p><button className="primary magnetic" onClick={()=>void startQuiz(notes)} disabled={!canQuiz||starting||!status}><Play size={18}/> {starting?'문제 만드는 중...':'복습 퀴즈 시작'}</button></div><div className="study-orb" aria-hidden><Layers size={43}/><i/><i/></div></div>
 <div className="home-stats"><div><BookOpen size={19}/><strong>{notes.length}</strong><small>강의 노트</small></div><div><Sparkles size={19}/><strong>{cards.length}</strong><small>복습 카드</small></div><div><Flame size={19}/><strong>{xp.toLocaleString()}</strong><small>XP · 최고 {best} 콤보</small></div></div>
 <div className="quick-grid"><button className="quick-card" onClick={()=>file.current?.click()}><Upload size={24}/><div><strong>텍스트 불러오기</strong><small>TXT 파일을 노트로 저장</small></div></button><button className="quick-card" onClick={()=>setRecord(true)}><Mic size={24}/><div><strong>강의 녹음</strong><small>추후 연동 기능</small></div></button></div><input ref={file} type="file" accept=".txt,text/plain" hidden onChange={e=>void importText(e.target.files?.[0])}/>
 {message&&!draft&&<p role="status" className="form-error">{message}</p>}
 <div className="section-heading"><h2>내 강의 노트</h2></div><div className="panel">{notes.length?notes.map(n=><div className="note-list-item" key={n.id}><button className="note-row" onClick={()=>edit(n)}><span className="note-icon"><FileText size={21}/></span><span><strong>{n.title}</strong><small>{n.subject||'과목 미분류'} · 복습 카드 {n.cards.length}개{n.generationSource==='ai'?' · AI 분석':''}</small>{n.summary&&<small className="note-summary-preview">{n.summary}</small>}</span></button><button className="secondary note-quiz" onClick={()=>void startQuiz([n])} disabled={!status||starting||(!n.cards.length&&!n.content.trim())}><Play size={15}/> {n.cards.length?'퀴즈':'퀴즈 만들기'}</button></div>):<EmptyState Icon={FileText} title="첫 강의 노트를 만들어 보세요" detail="직접 공부한 내용을 입력하면 복습 카드를 만들 수 있어요." action={()=>edit(emptyNote(scope))} label="노트 작성"/>}</div>
 {attempts.length>0&&<><div className="section-heading"><h2>최근 복습 결과</h2></div><div className="panel">{attempts.slice(0,5).map(a=><div className="expense-row" key={a.id}><div><strong>{a.correct}/{a.total} 정답</strong><small>{new Date(a.finishedAt).toLocaleDateString('ko-KR')}</small></div><span className="price">+{a.points} XP</span></div>)}</div></>}
 {draft&&<Modal title={notes.some(n=>n.id===draft.id)?'노트 편집':'새 강의 노트'} onClose={()=>!saving&&!starting&&setDraft(null)}><form className="stack-form" onSubmit={save}><fieldset className="ai-fieldset" disabled={starting||saving}>
 <label htmlFor="noteTitle">제목</label><input id="noteTitle" value={draft.title} onChange={e=>patch('title',e.target.value)} maxLength={120} required/>
 <label htmlFor="subject">과목</label><input id="subject" value={draft.subject} onChange={e=>patch('subject',e.target.value)} maxLength={100}/>
 <label htmlFor="content">강의 내용</label><textarea id="content" value={draft.content} onChange={e=>{patch('content',e.target.value);}} rows={6} maxLength={20000} placeholder="강의 내용을 붙여넣으세요. 저장하면 복습 카드가 자동 생성됩니다."/>
 {draft.summary&&<div className="ai-summary"><strong><Sparkles size={16}/> AI 핵심 요약</strong><p>{draft.summary}</p><small>AI 요약과 정답은 원문과 비교해 확인하세요.</small></div>}<div className="cards-editor-head"><div><strong>복습 카드</strong><small>강의 내용에서 자동으로 만들거나 직접 편집해요.</small></div><button type="button" className="secondary" disabled={draft.cards.length>=200} onClick={()=>patch('cards',[...draft.cards,{id:crypto.randomUUID(),question:'',answer:''}])}><Plus size={17}/> 카드</button></div>
 <button type="button" className="secondary" disabled={!status||!draft.content.trim()} onClick={()=>void parseCards()}>강의 내용으로 퀴즈 카드 만들기</button>{status?.configured&&gemini&&<><button type="button" className="primary full" disabled={!draft.content.trim()} onClick={()=>void parseCards(true)}><Sparkles size={17}/> Gemini로 카드 분석</button><small className="ai-privacy">개인정보·기밀 없는 내용만 Gemini로 전송하세요. 일반 저장은 로컬로 처리합니다.</small></>}{status?.configured&&!gemini&&<small className="ai-privacy">AI 분석 버튼을 누르거나 카드 없이 저장하면 강의 내용이 OpenAI API로 전송됩니다.</small>}
 {draft.cards.map((c,i)=><div className="card-editor" key={c.id}><div><strong>카드 {i+1}</strong><button type="button" className="icon-btn danger-text" aria-label={`카드 ${i+1} 삭제`} onClick={()=>patch('cards',draft.cards.filter(x=>x.id!==c.id))}><Trash2 size={17}/></button></div><label htmlFor={'q-'+c.id}>질문</label><textarea id={'q-'+c.id} value={c.question} onChange={e=>patchCard(c.id,'question',e.target.value)} rows={2} maxLength={500} required/><label htmlFor={'a-'+c.id}>정답</label><textarea id={'a-'+c.id} value={c.answer} onChange={e=>patchCard(c.id,'answer',e.target.value)} rows={2} maxLength={500} required/>{c.evidence&&<small className="ai-evidence">원문 근거: {c.evidence}</small>}</div>)}
 </fieldset>{starting&&<p className="ai-privacy" role="status">강의 분석 중…</p>}{message&&<p role="status" className="field-hint">{message}</p>}
 <button className="primary full" disabled={saving||starting||!status}>{saving?'저장 중...':'노트 저장'}</button>{notes.some(n=>n.id===draft.id)&&<button type="button" className="secondary danger-text" disabled={saving||starting} onClick={()=>confirmDelete?remove():setConfirmDelete(true)}>{confirmDelete?'삭제 확인':'노트 삭제'}</button>}</form></Modal>}
 {record&&<Modal title="강의 녹음" onClose={()=>setRecord(false)}><p>현재는 직접 작성한 내용과 TXT 파일만 저장합니다. 실제 음성 전사, PDF·PPT 분석 기능은 다음 개발 단계예요.</p></Modal>}
 </section>;
}
