import { useState,type FormEvent } from 'react';
import { ArrowRight,CheckCircle2,Eye,EyeOff,LockKeyhole,Mail,Sparkles,NotebookPen,Utensils,CalendarDays } from 'lucide-react';
import { Brand,BrandIcon } from '../components/Layout';
import { api } from '../data/api';
import type { Session } from '../types';

export default function Login({ onLogin }: {onLogin:(session:Session)=>void}) {
 const [signup,setSignup]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 function switchMode(next:boolean){setSignup(next);setError('');setSuccess('');setPassword('');setConfirm('');setVisible(false);}
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setError('');setSuccess('');
  try{
   if(signup){
    if(password!==confirm)throw new Error('비밀번호가 일치하지 않아요.');
    const result=await api.register(name,email,password);
    setSignup(false);setPassword('');setConfirm('');setVisible(false);setSuccess(result.message);
   }else onLogin(await api.login(email,password));
  }catch(err){setError(err instanceof Error?err.message:'요청에 실패했어요.');}finally{setBusy(false);}
 }
 return <main className="login">
  <section className="login-visual"><div className="login-aurora" aria-hidden><i/><i/></div><Brand/><div className="login-orb"/><div className="login-core" aria-hidden><BrandIcon/></div><div className="login-floaters" aria-hidden><span className="login-float float-note"><NotebookPen size={27}/></span><span className="login-float float-meal"><Utensils size={26}/></span><span className="login-float float-time"><CalendarDays size={25}/></span></div><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/><div className="spark-points" aria-hidden>{Array.from({length:18},(_,i)=><i key={i} style={{'--i':i,'--x':(11+(i*29)%78)+'%','--y':(10+(i*17)%62)+'%'} as React.CSSProperties}/>)}</div>
   <div className="hero-copy"><div className="hero-ai-label"><Sparkles size={16}/> 나만의 대학생활 비서</div><h1>대학생활,<br/><em>조금 더 가볍게.</em></h1><p>공부에서 한 끼까지. 내 하루를 직접 설계하세요.</p></div>
  </section>
  <section className="login-side"><form className="login-form login-form-v5" data-mode={signup?'signup':'login'} onSubmit={submit}>
   <span className="login-form-mark" aria-hidden><BrandIcon/></span>
   <h2 key={String(signup)} className="route-enter">{signup?'함께 시작해요.':'반가워요!'}</h2><p>{signup?'새로운 로컬 계정을 만들어 볼까요?':'내 대학생활로 로그인하세요.'}</p>
   {success&&<div className="form-success" role="status"><CheckCircle2 size={18}/>{success}</div>}
   {error&&<div className="form-error" role="alert">{error}</div>}
   {signup&&<><label htmlFor="name">이름 또는 별명</label><input id="name" value={name} onChange={e=>setName(e.target.value)} required maxLength={24} autoComplete="nickname" placeholder="이름을 입력하세요"/></>}
   <label htmlFor="email"><Mail size={16}/> 이메일</label><input id="email" value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" required maxLength={254} placeholder="이메일 주소"/>
   <label htmlFor="password"><LockKeyhole size={16}/> 비밀번호</label><div className="password-wrap"><input id="password" type={visible?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={signup?'new-password':'current-password'} required minLength={8} maxLength={128} placeholder={signup?'8자 이상 비밀번호':'비밀번호를 입력하세요'}/><button type="button" className="icon-btn password-toggle" onClick={()=>setVisible(v=>!v)} aria-label={visible?'비밀번호 숨기기':'비밀번호 표시'}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
   {signup&&<><label htmlFor="confirm">비밀번호 확인</label><input id="confirm" type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} placeholder="비밀번호 한 번 더 입력"/></>}
   <button type="submit" className="primary full magnetic" disabled={busy}>{busy?'처리 중...':signup?'회원가입 완료':'로그인'}<ArrowRight size={19}/></button>
   <p className="login-switch">{signup?'이미 계정이 있으신가요?':'처음이신가요?'} <button type="button" className="text-button" disabled={busy} onClick={()=>switchMode(!signup)}>{signup?'로그인':'회원가입'}</button></p>
   <p className="demo-note">로컬 개발용 회원가입입니다. 다른 서비스에서 쓰는 비밀번호는 사용하지 마세요. 이메일 인증·비밀번호 복구는 아직 연결되지 않았어요.</p>
  </form></section>
 </main>;
}
