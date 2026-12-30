import { useState,useEffect,useRef,type FormEvent } from 'react';
import { Heart,MapPin,School,Footprints,Plus,Wallet,Utensils,Pencil,Trash2,Sparkles,Shuffle,ArrowRight } from 'lucide-react';
import { PageHeading } from '../components/Layout';
import { CampusMapShortcuts,NaverMapLink } from '../components/NaverMapLink';
import { cafeteriaQuery,nearbyFoodQuery,menuIdeaQuery,registeredMealQuery } from '../data/naverMap';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { localDate,totalThisWeek } from '../data/campus';
import { recommendMeal,tastes } from '../data/mealRecommend';
import type { CampusProfile,Expense,Meal,MealTaste,Mutate } from '../types';
type LocationFilter='all'|'campus'|'nearby';type Filter='all'|'cheap'|'rice'|'noodles'|'favorites';
const locations=[{id:'all',label:'전체'},{id:'campus',label:'교내 학식'},{id:'nearby',label:'학교 주변'}] as const;
const filters=[{id:'all',label:'전체 메뉴'},{id:'cheap',label:'7천 원 이하'},{id:'rice',label:'밥'},{id:'noodles',label:'면'},{id:'favorites',label:'찜한 메뉴'}] as const;
const blank=(scope:string):Meal=>({id:crypto.randomUUID(),scope,name:'',price:0,category:'rice',locationType:'campus',venue:'',address:'',detail:''});
export default function Meals({meals,profile,scope,favorites,budget,expenses,mutate,mealTaste='any'}:{meals:Meal[];profile:CampusProfile;scope:string;favorites:string[];budget:number;expenses:Expense[];mutate:Mutate;mealTaste?:MealTaste}){
 const [filter,setFilter]=useState<Filter>('all'),[location,setLocation]=useState<LocationFilter>('all'),[draft,setDraft]=useState<Meal|null>(null),[budgetDraft,setBudgetDraft]=useState<string|null>(null),[expenseDraft,setExpenseDraft]=useState<Expense|null>(null),[saving,setSaving]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
 const spent=totalThisWeek(expenses),remaining=budget-spent;
 const remainingBudget=budget?Math.max(0,remaining):null;
 const [taste,setTaste]=useState<MealTaste>(mealTaste),[pick,setPick]=useState(()=>recommendMeal(meals,mealTaste,remainingBudget,favorites)),[pickVersion,setPickVersion]=useState(0);
 const recommendInputs=JSON.stringify([remainingBudget,favorites,meals.map(m=>[m.id,m.name,m.price,m.venue,m.category,m.detail,m.address,m.locationType])]);
 const lastInputs=useRef(recommendInputs);
 useEffect(()=>{
  if(lastInputs.current!==recommendInputs){lastInputs.current=recommendInputs;setPick(recommendMeal(meals,taste,remainingBudget,favorites));setPickVersion(n=>n+1);}
 },[recommendInputs]);
 function choose(next:MealTaste,rotate=false){
  setTaste(next);setPick(recommendMeal(meals,next,remainingBudget,favorites,rotate?pick.name:undefined));setPickVersion(n=>n+1);
  if(next!==taste)void mutate(s=>({...s,mealTaste:next}));
 }

 const visible=meals.filter(m=>(location==='all'||m.locationType===location)&&(filter==='all'||(filter==='cheap'?m.price<=7000:filter==='favorites'?favorites.includes(m.id):m.category===filter)));
 function edit(m:Meal){setDraft({...m});setConfirmDelete(false);}
 async function save(e:FormEvent){e.preventDefault();if(!draft||saving)return;setSaving(true);const m={...draft,name:draft.name.trim(),venue:draft.venue.trim(),address:draft.address.trim(),detail:draft.detail.trim()};
  const ok=await mutate(s=>({...s,meals:[...s.meals.filter(x=>x.id!==m.id),m]}),'메뉴를 저장했어요.');setSaving(false);if(ok)setDraft(null);}
 async function remove(){if(!draft||saving)return;setSaving(true);const mealId=draft.id;const ok=await mutate(s=>({...s,meals:s.meals.filter(m=>m.id!==mealId),favorites:s.favorites.filter(id=>id!==mealId)}),'메뉴를 삭제했어요.');setSaving(false);if(ok)setDraft(null);}
 async function saveBudget(e:FormEvent){e.preventDefault();if(budgetDraft===null||saving)return;setSaving(true);const ok=await mutate(s=>({...s,weeklyBudget:Number(budgetDraft)}),'주간 식비 예산을 저장했어요.');setSaving(false);if(ok)setBudgetDraft(null);}
 async function saveExpense(e:FormEvent){e.preventDefault();if(!expenseDraft||saving)return;setSaving(true);const x={...expenseDraft,name:expenseDraft.name.trim()};const ok=await mutate(s=>({...s,expenses:[...s.expenses.filter(e=>e.id!==x.id),x]}),'지출을 기록했어요.');setSaving(false);if(ok)setExpenseDraft(null);}
 function patch<K extends keyof Meal>(key:K,value:Meal[K]){setDraft(p=>p?{...p,[key]:value}:null);}
 function logMeal(m?:Meal,name=''){setExpenseDraft({id:crypto.randomUUID(),scope,name:m?.name||name,amount:m?.price??NaN,date:localDate()});}
 return <section><PageHeading title="대학생의 한 끼" subtitle={`${profile.schoolName} · ${profile.campusArea||'캠퍼스 주변'}`} action={<button className="primary magnetic" onClick={()=>edit(blank(scope))}><Plus size={18}/> 메뉴</button>}/>
 <CampusMapShortcuts profile={profile}/>
 <div className="meal-recommender glow-panel">
   <div className="recommend-top"><span><Sparkles size={19}/> 오늘의 메뉴 추천</span><button className="text-button" onClick={()=>choose(taste,true)}><Shuffle size={17}/> 다시 고르기</button></div>
   <div className="recommend-content" key={pickVersion}>
     <div className="food-orbit" aria-hidden><i/><i/><span>{pick.symbol}</span></div>
     <div className="recommend-copy"><small>{pick.source==='saved'?'내가 등록한 메뉴':'일반 메뉴 아이디어'}</small><h2>{pick.name}</h2><p>{pick.description}</p>{pick.source==='idea'&&<small className="recommend-caution">학교 주변 판매 여부·가격은 아직 확인되지 않았어요.</small>}</div>
   </div>
   <div className="taste-chips">{tastes.map(t=><button key={t.id} type="button" className={taste===t.id?'selected':''} aria-pressed={taste===t.id} onClick={()=>choose(t.id)}>{t.label}</button>)}</div>
   <div className="recommend-map-row"><NaverMapLink query={pick.meal?registeredMealQuery(profile,pick.meal):menuIdeaQuery(profile,pick.name)} label="네이버 지도에서 찾기"/><NaverMapLink app query={pick.meal?registeredMealQuery(profile,pick.meal):menuIdeaQuery(profile,pick.name)} label="앱으로 열기" ariaLabel="추천 메뉴를 네이버 지도 앱에서 찾기"/></div>
   <div className="recommend-actions"><button className="primary magnetic" onClick={()=>choose(taste,true)}><Sparkles size={18}/> 메뉴 골라줘</button><button className="secondary" onClick={()=>logMeal(pick.meal,pick.name)}>이 메뉴로 기록 <ArrowRight size={17}/></button></div>
 </div>
 <div className="budget budget-v3"><div className="budget-top"><span><Wallet size={18}/> 이번 주 식비</span><button className="text-button" onClick={()=>setBudgetDraft(String(budget||''))}>{budget?'예산 수정':'예산 설정'}</button></div><div><strong>{spent.toLocaleString()}원</strong>{budget>0&&<small> / {budget.toLocaleString()}원</small>}</div><div className="budget-track"><i style={{width:budget?Math.min(100,spent/budget*100)+'%':'0%'}}/></div><div className="budget-detail"><span>{budget?Math.round(spent/budget*100)+'% 사용':'예산 미설정'}</span><span>{budget?remaining>=0?remaining.toLocaleString()+'원 남음':Math.abs(remaining).toLocaleString()+'원 초과':''}</span></div><button className="secondary full expense-add" onClick={()=>logMeal()}><Plus size={17}/> 식비 지출 추가</button></div>
 <div className="section-heading"><h2>내가 등록한 메뉴</h2></div><div className="location-tabs">{locations.map(l=><button className={`location-tab ${location===l.id?'selected':''}`} aria-pressed={location===l.id} key={l.id} onClick={()=>setLocation(l.id)}>{l.id==='campus'?<School size={19}/>:l.id==='nearby'?<MapPin size={19}/>:<Footprints size={19}/>}<span>{l.label}</span></button>)}</div><div className="chips meal-filters">{filters.map(f=><button className={`chip ${filter===f.id?'selected':''}`} key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
 {visible.length?<div className="meal-grid" key={filter+location}>{visible.map(m=><article className="meal-card meal-real" key={m.id}><div className="meal-visual"><div className="meal-illustration"><Utensils size={44}/></div><span className="meal-location">{m.locationType==='campus'?'교내 학식':'학교 주변'}</span></div><div className="meal-body"><div><h3>{m.name}</h3><span className="price">{m.price.toLocaleString()}원</span><p>{m.venue}</p>{m.address&&<small className="distance"><MapPin size={13}/>{m.address}</small>}{m.detail&&<p>{m.detail}</p>}</div><button className={`icon-btn favorite ${favorites.includes(m.id)?'hearted':''}`} aria-pressed={favorites.includes(m.id)} aria-label={m.name+' 찜하기'} onClick={()=>void mutate(s=>({...s,favorites:s.favorites.includes(m.id)?s.favorites.filter(id=>id!==m.id):[...s.favorites,m.id]}))}><Heart size={22} fill={favorites.includes(m.id)?'currentColor':'none'}/></button></div><NaverMapLink query={registeredMealQuery(profile,m)} label="네이버 지도" ariaLabel={m.name+' 위치 네이버 지도에서 찾기'} className="meal-map-button"/><div className="meal-actions"><button className="secondary" onClick={()=>logMeal(m)}>지출 기록</button><button className="icon-btn secondary" aria-label={m.name+' 수정'} onClick={()=>edit(m)}><Pencil size={17}/></button></div></article>)}</div>:<div className="panel"><EmptyState Icon={Utensils} title={meals.length?'조건에 맞는 메뉴가 없어요':'등록된 메뉴가 아직 없어요'} detail="실제 식당이나 학식 메뉴의 이름과 가격을 직접 입력해 주세요." action={()=>edit(blank(scope))} label="메뉴 추가"/><div className="empty-map-action"><NaverMapLink query={location==='campus'?cafeteriaQuery(profile):nearbyFoodQuery(profile)} label="지도에서 식당 찾기"/></div></div>}
 <div className="section-heading"><h2>식비 기록</h2></div><div className="panel">{expenses.length?expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=><div className="expense-row" key={x.id}><div><strong>{x.name}</strong><small>{x.date}</small></div><span>{x.amount.toLocaleString()}원</span><button className="text-button" onClick={()=>setExpenseDraft({...x})} aria-label={x.name+' 지출 수정'}>수정</button></div>):<EmptyState Icon={Wallet} title="지출 기록이 없어요"/>}</div>
 <p className="demo-note">추천은 선택한 취향과 저장한 메뉴·식비를 바탕으로 하는 로컬 추천입니다. 네이버 지도에서 장소 검색 후 실제 위치와 영업 정보를 확인하고 길찾기를 선택하세요. 학식 메뉴·가격의 자동 수집은 지원하지 않아요.</p>
 {draft&&<Modal title={meals.some(m=>m.id===draft.id)?'메뉴 수정':'메뉴 등록'} onClose={()=>!saving&&setDraft(null)}><form onSubmit={save} className="stack-form">
 <label htmlFor="location">식사 위치</label><select id="location" value={draft.locationType} onChange={e=>patch('locationType',e.target.value as Meal['locationType'])}><option value="campus">교내 학식</option><option value="nearby">학교 주변</option></select>
 <label htmlFor="venue">식당 또는 학식 이름</label><input id="venue" value={draft.venue} onChange={e=>patch('venue',e.target.value)} maxLength={120} required placeholder="직접 입력"/>
 <label htmlFor="meal">메뉴 이름</label><input id="meal" value={draft.name} onChange={e=>patch('name',e.target.value)} maxLength={100} required/>
 <div className="form-two"><div><label htmlFor="price">가격 (원)</label><input id="price" type="number" min={0} max={100000000} value={Number.isNaN(draft.price)?'':draft.price} onChange={e=>patch('price',e.target.valueAsNumber)} required/></div><div><label htmlFor="category">분류</label><select id="category" value={draft.category} onChange={e=>patch('category',e.target.value as Meal['category'])}><option value="rice">밥</option><option value="noodles">면</option><option value="other">기타</option></select></div></div>
 <label htmlFor="address">위치 (선택)</label><input id="address" value={draft.address} onChange={e=>patch('address',e.target.value)} maxLength={200} placeholder="건물·주소 등"/>
 <label htmlFor="mealNote">메모</label><textarea id="mealNote" rows={2} value={draft.detail} onChange={e=>patch('detail',e.target.value)} maxLength={500}/><button className="primary full" disabled={saving}>{saving?'저장 중...':'저장'}</button>
 {meals.some(m=>m.id===draft.id)&&<button type="button" className="secondary danger-text" onClick={()=>confirmDelete?remove():setConfirmDelete(true)} disabled={saving}><Trash2 size={17}/>{confirmDelete?'삭제 확인':'삭제'}</button>}</form></Modal>}
 {budgetDraft!==null&&<Modal title="주간 식비 예산" onClose={()=>!saving&&setBudgetDraft(null)}><form className="stack-form" onSubmit={saveBudget}><label htmlFor="budget">예산 (원)</label><input id="budget" type="number" min={0} max={100000000} value={budgetDraft} onChange={e=>setBudgetDraft(e.target.value)} required/><button className="primary full" disabled={saving}>예산 저장</button></form></Modal>}
 {expenseDraft&&<Modal title={expenses.some(x=>x.id===expenseDraft.id)?'지출 수정':'지출 등록'} onClose={()=>!saving&&setExpenseDraft(null)}><form className="stack-form" onSubmit={saveExpense}><label htmlFor="expenseName">지출 이름</label><input id="expenseName" value={expenseDraft.name} onChange={e=>setExpenseDraft(p=>p?{...p,name:e.target.value}:null)} maxLength={100} required/><label htmlFor="expenseAmount">금액 (원)</label><input id="expenseAmount" type="number" min={0} max={100000000} value={Number.isNaN(expenseDraft.amount)?'':expenseDraft.amount} onChange={e=>setExpenseDraft(p=>p?{...p,amount:e.target.valueAsNumber}:null)} required/><label htmlFor="date">날짜</label><input id="date" type="date" value={expenseDraft.date} onChange={e=>setExpenseDraft(p=>p?{...p,date:e.target.value}:null)} required/><button className="primary full" disabled={saving}>지출 저장</button>{expenses.some(x=>x.id===expenseDraft.id)&&<button type="button" className="secondary danger-text" disabled={saving} onClick={async()=>{if(!window.confirm('이 지출 기록을 삭제할까요?'))return;setSaving(true);const ok=await mutate(s=>({...s,expenses:s.expenses.filter(x=>x.id!==expenseDraft.id)}),'지출을 삭제했어요.');setSaving(false);if(ok)setExpenseDraft(null);}}>삭제</button>}</form></Modal>}
 </section>;
}
