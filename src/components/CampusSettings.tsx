import { useState, type FormEvent } from 'react';
import { ArrowRight, GraduationCap, MapPin, School, BookOpen, Check,ChevronDown } from 'lucide-react';
import { isValidProfile, normalizeProfile, schools, selectSchool,newProfile } from '../data/campus';
import type { CampusProfile } from '../types';
import { Brand,BrandIcon } from './Layout';

export default function CampusSettings({ initial, onboarding = false, onSave, onCancel }: { initial: CampusProfile; onboarding?: boolean; onSave: (profile: CampusProfile) => Promise<boolean>; onCancel?: () => void }) {
 const [draft,setDraft]=useState(initial),[saving,setSaving]=useState(false);
 const update=(key:keyof CampusProfile,value:string)=>setDraft(prev=>({...prev,[key]:value}));
 async function save(profile:CampusProfile){
  if(saving||!isValidProfile(profile))return;setSaving(true);
  try{await onSave(normalizeProfile(profile));}finally{setSaving(false);}
 }
 const submit=(e:FormEvent)=>{e.preventDefault();void save(draft);};
 const schoolFields=<div className="settings-fields compact-settings">
  <label htmlFor="school"><School size={17}/> 학교 <small aria-hidden="true">선택</small></label>
  <select id="school" aria-label="학교" value={draft.schoolId} onChange={e=>setDraft(p=>selectSchool(p,e.target.value))}>{schools.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select>
  {draft.schoolId==='custom'&&<input id="customSchool" aria-label="학교 이름 직접 입력" value={draft.schoolName} onChange={e=>update('schoolName',e.target.value)} placeholder="학교명" required maxLength={70}/>}
  <label htmlFor="department"><BookOpen size={17}/> 학과 <small aria-hidden="true">선택</small></label>
  <input id="department" aria-label="학과" value={draft.department==='미설정'?'':draft.department} onChange={e=>update('department',e.target.value)} placeholder="예: 소프트웨어학과" maxLength={60}/>
 </div>;
 if(!onboarding)return <form className="panel settings-form" onSubmit={submit}>{schoolFields}
  <details className="advanced-settings"><summary>추가 설정 <ChevronDown size={16}/></summary><div className="settings-fields">
  <label htmlFor="nickname">이름</label><input id="nickname" maxLength={24} value={draft.nickname} onChange={e=>update('nickname',e.target.value)} required/>
  <label htmlFor="campusArea"><MapPin size={16}/> 캠퍼스 지역</label><input id="campusArea" value={draft.campusArea} onChange={e=>update('campusArea',e.target.value)} maxLength={80}/>
  <label htmlFor="grade"><GraduationCap size={16}/> 학년</label><select id="grade" value={draft.grade} onChange={e=>update('grade',e.target.value)}>{['1','2','3','4','5+'].map(g=><option key={g} value={g}>{g==='5+'?'기타':g+'학년'}</option>)}</select>
  <label htmlFor="assistantName">AI 비서 이름</label><input id="assistantName" value={draft.assistantName} onChange={e=>update('assistantName',e.target.value)} maxLength={20}/>
  </div></details>
  <button className="primary full" type="submit" disabled={saving||!isValidProfile(draft)}><Check size={18}/> {saving?'저장 중...':'변경사항 저장'}</button>
  <p className="demo-note">학교·학과별 데이터는 따로 보관됩니다. 처음 학교나 학과를 설정하면 미설정 상태의 관련 기록은 선택한 학교·학과로 옮겨집니다.</p></form>;
 return <main className="setup-shell quick-setup">
  <header className="setup-header"><Brand/><button className="text-button" onClick={onCancel} disabled={saving}>로그아웃</button></header>
  <div className="setup-card route-enter">
   <div className="setup-icon setup-glow"><BrandIcon/></div>
   <h1>바로 시작해 볼까요?</h1><p>학교와 학과는 나중에 설정해도 돼요.</p>
   <form className="settings-form" onSubmit={submit}>{schoolFields}
    <button className="primary full magnetic" disabled={saving||!isValidProfile(draft)}>{saving?'준비 중...':'대학생활 시작'} <ArrowRight size={18}/></button>
    <button type="button" className="text-button setup-skip" onClick={()=>void save(newProfile(initial.nickname))} disabled={saving}>설정 건너뛰기</button>
   </form>
  </div>
 </main>;
}
