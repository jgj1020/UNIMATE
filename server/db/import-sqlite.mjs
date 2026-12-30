// Read a SQLite snapshot, validate and normalize into PostgreSQL, round-trip verification,
// default rollback-only dry run. Do not migrate active sessions or mutate the SQLite source.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { existsSync,statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateState } from '../api.mjs';
import { DatabaseSetupError,isUuid,loadLocalEnv,makePool,safeError,setUserContext } from './connection.mjs';

const fields={
  state:['profile','events','notes','meals','expenses','favorites','attempts','weeklyBudget','mealTaste'],
  profile:['nickname','schoolId','schoolName','campusArea','department','grade','assistantName'],
  events:['id','scope','day','time','title','detail','kind','durationMinutes','dueDate','date'],
  notes:['id','scope','title','subject','content','cards','updatedAt','summary','generationSource'],
  meals:['id','scope','name','price','category','locationType','venue','address','detail'],
  expenses:['id','scope','name','amount','date'],
  attempts:['id','scope','finishedAt','total','correct','points','bestStreak'],
  cards:['id','question','answer','evidence']
};
const recordTypes=['events','notes','meals','expenses','attempts'];
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
const canonical=value=>JSON.stringify(stable(value));
const sha=value=>createHash('sha256').update(canonical(value)).digest('hex');
function reject(message){throw new DatabaseSetupError(message);}
function onlyFields(value,type){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields[type].includes(k)))reject(type+'에 이전 도구가 알지 못하는 필드가 있습니다.');
}
function parseScope(scope,study){
  let data;
  try{data=JSON.parse(scope);}catch{reject('범위(scope) 값이 올바른 JSON이 아닙니다.');}
  if(!Array.isArray(data)||data.length!==(study?4:3)||data.some(x=>typeof x!=='string')||
     !data[0].trim()||data[0].length>100||!data[1].trim()||data[1].length>70||
     (study?(!data[2].trim()||data[2].length>60||!['1','2','3','4','5+'].includes(data[3])):data[2].length>80))reject('학교/학과 범위가 지원 형식과 다릅니다.');
  return data;
}
function checkState(s){
  if(!validateState(s))reject('기존 앱 데이터 검증에 실패했습니다.');
  onlyFields(s,'state');
  if(s.profile){
    onlyFields(s.profile,'profile');
    // UI saves these trimmed. Refuse noncanonical old values rather than alter private data silently.
    if([s.profile.schoolName,s.profile.campusArea,s.profile.department].some(v=>v.trim()!==v))reject('프로필 학교/학과의 공백을 정리한 뒤 다시 검사하세요.');
  }
  for(const type of recordTypes)for(const row of s[type]){
    onlyFields(row,type);parseScope(row.scope,['events','notes','attempts'].includes(type));
    if(type==='notes'){
      if(new Date(row.updatedAt).toISOString()!==row.updatedAt)reject('노트 수정 시간이 표준 ISO 형식이 아닙니다.');
      for(const card of row.cards)onlyFields(card,'cards');
    }
    if(type==='attempts'&&(new Date(row.finishedAt).toISOString()!==row.finishedAt||row.bestStreak>row.correct))reject('복습 결과의 시간 또는 최고 콤보가 유효하지 않습니다.');
    if(type==='events'){
      const optionalInvalid=['date','dueDate'].some(k=>Object.hasOwn(row,k)&&(!row[k]||typeof row[k]!=='string'));
      if(optionalInvalid||(row.kind==='assignment'?!row.dueDate||row.date||((new Date(row.dueDate+'T00:00:00Z').getUTCDay()+6)%7)!==row.day:!!row.dueDate))reject('일정 반복/과제 마감일 형식이 유효하지 않습니다.');
    }
  }
  const mealIds=new Set(s.meals.map(m=>m.id));
  if(new Set(s.favorites).size!==s.favorites.length||s.favorites.some(id=>!mealIds.has(id)))reject('중복 또는 연결 대상이 없는 찜한 메뉴가 있습니다.');
}
export function readSqliteSnapshot(source){
  const path=resolve(source);
  if(!existsSync(path)||!statSync(path).isFile())reject('SQLite 원본 또는 백업 파일이 없습니다.');
  let db;
  try{
    db=new DatabaseSync(path,{readOnly:true});
    db.exec('PRAGMA query_only=ON; BEGIN');
    const check=db.prepare('PRAGMA quick_check').all();
    if(check.length!==1||Object.values(check[0])[0]!=='ok')reject('SQLite 무결성 검사에 실패했습니다.');
    const cols=db.prepare('PRAGMA table_info(accounts)').all().map(x=>x.name).sort();
    if(canonical(cols)!==canonical(['id','email','name','salt','password_hash','state','revision'].sort()))reject('지원하지 않는 SQLite accounts 스키마입니다.');
    const rows=db.prepare('SELECT id,email,name,salt,password_hash,state,revision FROM accounts ORDER BY id').all();
    const snapshot=[];
    for(const [index,row] of rows.entries()){
      try{
        const {state,...account}=row;
        if(!isUuid(account.id)||account.id.toLowerCase()!==account.id||typeof account.email!=='string'||account.email!==account.email.trim().toLowerCase()||
           !/^\S+@\S+\.\S+$/.test(account.email)||account.email.length>254||typeof account.name!=='string'||!account.name.trim()||account.name.length>24||
           !/^[0-9a-f]{32}$/.test(account.salt)||!/^[0-9a-f]{128}$/.test(account.password_hash)||!Number.isSafeInteger(account.revision)||account.revision<0)reject('계정 또는 비밀번호 해시 형식이 유효하지 않습니다.');
        let parsed;
        try{parsed=JSON.parse(state);}catch{reject('계정 JSON이 손상되었습니다.');}
        checkState(parsed);snapshot.push({...account,state:parsed});
      }catch(e){reject('원본 계정 '+(index+1)+'번 검사 실패: '+(e instanceof DatabaseSetupError?e.message:'데이터 형식을 확인하세요.'));}
    }
    db.exec('COMMIT');
    return snapshot;
  }catch(e){
    if(e instanceof DatabaseSetupError)throw e;
    reject('SQLite 읽기 전용 검사에 실패했습니다. 원본 스냅샷과 경로를 확인하세요.');
  }finally{db?.close();}
}
export function snapshotCounts(accounts){
  const out={accounts:accounts.length,profiles:0,studyContexts:0,campusContexts:0,events:0,notes:0,studyCards:0,quizAttempts:0,meals:0,expenses:0,favorites:0};
  for(const {state:s} of accounts){
    const study=new Set([...s.events,...s.notes,...s.attempts].map(x=>x.scope));
    const campus=new Set([...s.meals,...s.expenses].map(x=>x.scope));
    if(s.profile){out.profiles++;study.add(studyScope(s.profile));campus.add(campusScope(s.profile));}
    out.studyContexts+=study.size;out.campusContexts+=campus.size;
    out.events+=s.events.length;out.notes+=s.notes.length;out.studyCards+=s.notes.reduce((sum,x)=>sum+x.cards.length,0);
    out.quizAttempts+=s.attempts.length;out.meals+=s.meals.length;out.expenses+=s.expenses.length;out.favorites+=s.favorites.length;
  }
  return out;
}
const studyScope=p=>JSON.stringify([p.schoolId,p.schoolName.trim(),p.department.trim(),p.grade]);
const campusScope=p=>JSON.stringify([p.schoolId,p.schoolName.trim(),p.campusArea.trim()]);
async function insertAccount(client,account){
  const {id,email,name,salt,password_hash,revision,state:s}=account;
  await client.query('INSERT INTO unimate.users(id,email,name,password_salt,password_hash,legacy_revision) VALUES($1,$2,$3,$4,$5,$6)',[id,email,name,salt,password_hash,revision]);
  await setUserContext(client,id);
  const study=new Map(),campus=new Map();
  async function ensureStudy(scope){
    if(!study.has(scope)){
      const [key,name,dept,grade]=parseScope(scope,true);
      const r=await client.query('INSERT INTO unimate.study_contexts(user_id,legacy_scope,school_key,school_name,department_name,grade) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,scope,key,name,dept,grade]);
      study.set(scope,r.rows[0].id);
    }
    return study.get(scope);
  }
  async function ensureCampus(scope){
    if(!campus.has(scope)){
      const [key,name,area]=parseScope(scope,false);
      const r=await client.query('INSERT INTO unimate.campus_contexts(user_id,legacy_scope,school_key,school_name,campus_area) VALUES($1,$2,$3,$4,$5) RETURNING id',[id,scope,key,name,area]);
      campus.set(scope,r.rows[0].id);
    }
    return campus.get(scope);
  }
  const p=s.profile;
  await client.query('INSERT INTO unimate.user_profiles(user_id,nickname,assistant_name,current_study_context_id,current_campus_context_id,school_key,school_name,weekly_budget,meal_taste) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [id,p?.nickname??null,p?.assistantName??null,p?await ensureStudy(studyScope(p)):null,p?await ensureCampus(campusScope(p)):null,p?.schoolId??null,p?.schoolName??null,s.weeklyBudget,s.mealTaste??null]);
  for(const [i,e] of s.events.entries())await client.query('INSERT INTO unimate.events(user_id,id,study_context_id,title,detail,kind,day,start_time,duration_minutes,event_date,due_date,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[id,e.id,await ensureStudy(e.scope),e.title,e.detail,e.kind,e.day,e.time,e.durationMinutes,e.date??null,e.dueDate??null,i]);
  for(const [i,n] of s.notes.entries()){
    await client.query('INSERT INTO unimate.notes(user_id,id,study_context_id,title,subject,content,summary,generation_source,updated_at,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,n.id,await ensureStudy(n.scope),n.title,n.subject,n.content,n.summary??null,n.generationSource??null,n.updatedAt,i]);
    for(const [j,c] of n.cards.entries())await client.query('INSERT INTO unimate.study_cards(user_id,note_id,id,question,answer,evidence,position) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,n.id,c.id,c.question,c.answer,c.evidence??null,j]);
  }
  for(const [i,a] of s.attempts.entries())await client.query('INSERT INTO unimate.quiz_attempts(user_id,id,study_context_id,finished_at,total,correct,points,best_streak,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id,a.id,await ensureStudy(a.scope),a.finishedAt,a.total,a.correct,a.points,a.bestStreak,i]);
  for(const [i,m] of s.meals.entries())await client.query('INSERT INTO unimate.meals(user_id,id,campus_context_id,name,price,category,location_type,venue,address,detail,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id,m.id,await ensureCampus(m.scope),m.name,m.price,m.category,m.locationType,m.venue,m.address,m.detail,i]);
  for(const [i,x] of s.expenses.entries())await client.query('INSERT INTO unimate.expenses(user_id,id,campus_context_id,name,amount,expense_date,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,x.id,await ensureCampus(x.scope),x.name,x.amount,x.date,i]);
  for(const [i,f] of s.favorites.entries())await client.query('INSERT INTO unimate.favorites(user_id,meal_id,sort_order) VALUES($1,$2,$3)',[id,f,i]);
}

// Reconstruct the existing app shape from normalized rows, for migration verification only.
// Includes original ID, school scopes, array order, card evidence, and password hash/salt.
export async function readImportedAccount(client,id){
  await setUserContext(client,id);
  const account=(await client.query('SELECT id,email,name,password_salt AS salt,password_hash,legacy_revision AS revision FROM unimate.users WHERE id=$1',[id])).rows[0];
  if(!account)reject('이전한 계정을 찾을 수 없습니다.');
  const rows=async sql=>(await client.query(sql,[id])).rows;
  const p=(await rows(`SELECT p.*,s.department_name,s.grade,c.campus_area FROM unimate.user_profiles p
    LEFT JOIN unimate.study_contexts s ON s.user_id=p.user_id AND s.id=p.current_study_context_id
    LEFT JOIN unimate.campus_contexts c ON c.user_id=p.user_id AND c.id=p.current_campus_context_id WHERE p.user_id=$1`))[0];
  if(!p)reject('이전한 프로필을 찾을 수 없습니다.');
  const profile=p.nickname===null?null:{nickname:p.nickname,schoolId:p.school_key,schoolName:p.school_name,campusArea:p.campus_area,department:p.department_name,grade:p.grade,assistantName:p.assistant_name};
  const events=(await rows(`SELECT e.*,c.legacy_scope,to_char(e.start_time,'HH24:MI') AS start_text,to_char(e.event_date,'YYYY-MM-DD') AS event_text,to_char(e.due_date,'YYYY-MM-DD') AS due_text
    FROM unimate.events e JOIN unimate.study_contexts c ON c.user_id=e.user_id AND c.id=e.study_context_id WHERE e.user_id=$1 ORDER BY e.sort_order,e.id`)).map(e=>({id:e.id,scope:e.legacy_scope,day:e.day,time:e.start_text,title:e.title,detail:e.detail,kind:e.kind,durationMinutes:e.duration_minutes,...(e.event_text!==null?{date:e.event_text}:{}),...(e.due_text!==null?{dueDate:e.due_text}:{})}));
  const cards=await rows('SELECT * FROM unimate.study_cards WHERE user_id=$1 ORDER BY note_id,position');
  const byNote=new Map();
  for(const c of cards){if(!byNote.has(c.note_id))byNote.set(c.note_id,[]);byNote.get(c.note_id).push({id:c.id,question:c.question,answer:c.answer,...(c.evidence!==null?{evidence:c.evidence}:{})});}
  const notes=(await rows('SELECT n.*,c.legacy_scope FROM unimate.notes n JOIN unimate.study_contexts c ON c.user_id=n.user_id AND c.id=n.study_context_id WHERE n.user_id=$1 ORDER BY n.sort_order,n.id')).map(n=>({id:n.id,scope:n.legacy_scope,title:n.title,subject:n.subject,content:n.content,cards:byNote.get(n.id)??[],updatedAt:n.updated_at.toISOString(),...(n.summary!==null?{summary:n.summary}:{}),...(n.generation_source!==null?{generationSource:n.generation_source}:{})}));
  const meals=(await rows('SELECT m.*,c.legacy_scope FROM unimate.meals m JOIN unimate.campus_contexts c ON c.user_id=m.user_id AND c.id=m.campus_context_id WHERE m.user_id=$1 ORDER BY m.sort_order,m.id')).map(m=>({id:m.id,scope:m.legacy_scope,name:m.name,price:m.price,category:m.category,locationType:m.location_type,venue:m.venue,address:m.address,detail:m.detail}));
  const expenses=(await rows("SELECT x.*,c.legacy_scope,to_char(x.expense_date,'YYYY-MM-DD') AS date_text FROM unimate.expenses x JOIN unimate.campus_contexts c ON c.user_id=x.user_id AND c.id=x.campus_context_id WHERE x.user_id=$1 ORDER BY x.sort_order,x.id")).map(x=>({id:x.id,scope:x.legacy_scope,name:x.name,amount:x.amount,date:x.date_text}));
  const attempts=(await rows('SELECT a.*,c.legacy_scope FROM unimate.quiz_attempts a JOIN unimate.study_contexts c ON c.user_id=a.user_id AND c.id=a.study_context_id WHERE a.user_id=$1 ORDER BY a.sort_order,a.id')).map(a=>({id:a.id,scope:a.legacy_scope,finishedAt:a.finished_at.toISOString(),total:a.total,correct:a.correct,points:a.points,bestStreak:a.best_streak}));
  const favorites=(await rows('SELECT meal_id FROM unimate.favorites WHERE user_id=$1 ORDER BY sort_order,meal_id')).map(f=>f.meal_id);
  return {...account,state:{profile,events,notes,meals,expenses,favorites,attempts,weeklyBudget:p.weekly_budget,...(p.meal_taste!==null?{mealTaste:p.meal_taste}:{})}};
}
export async function importSqlite(pool,source,{apply=false}={}){
  const accounts=readSqliteSnapshot(source),counts=snapshotCounts(accounts);
  if(apply&&!accounts.length)reject('원본에 이전할 계정이 없습니다.');
  const client=await pool.connect();let discard=false;
  try{
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(184221,701)');
    // Only one-time bootstrap to a truly empty target; never merge/overwrite an existing user's data.
    await client.query('LOCK TABLE unimate.users IN SHARE ROW EXCLUSIVE MODE');
    const target=(await client.query('SELECT (SELECT count(*) FROM unimate.users)::int AS users,(SELECT count(*) FROM unimate.import_runs)::int AS runs')).rows[0];
    if(target.users||target.runs)reject('대상 DB에 사용자 또는 이전 이력이 있습니다. 기존 데이터에 병합하거나 덮어쓰지 않습니다.');
    for(const [i,a] of accounts.entries()){
      try{
        await insertAccount(client,a);
        const restored=await readImportedAccount(client,a.id);
        if(sha(restored)!==sha(a))reject('원본과 PostgreSQL에서 재구성한 데이터가 일치하지 않습니다.');
      }catch(e){reject('계정 '+(i+1)+'번 이전 검증 실패: '+(e instanceof DatabaseSetupError?e.message:'SQL 제약 또는 데이터 형식 오류 ('+(e?.code??'unknown')+').'));}
    }
    // No raw source data in metadata. An empty or rolled-back dry run does not create an import record.
    if(apply){
      await client.query('INSERT INTO unimate.import_runs(source_digest,account_count,counts) VALUES($1,$2,$3::jsonb)',[sha(accounts),accounts.length,JSON.stringify(counts)]);
      await client.query('COMMIT');
    }else await client.query('ROLLBACK');
    return {mode:apply?'APPLIED':'DRY_RUN_ROLLED_BACK',counts,roundTripVerified:true,sessionsMigrated:0};
  }catch(e){
    try{await client.query('ROLLBACK');}catch{discard=true;}throw e;
  }finally{client.release(discard);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  let pool;
  try{
    const args=process.argv.slice(2);
    const valid=args.length===2||args.length===3;
    if(!valid||args[0]!=='--source'||!args[1]||(args[2]&&!['--dry-run','--apply'].includes(args[2])))reject('사용법: npm run db:import -- --source <SQLite 백업 경로> [--dry-run | --apply]');
    loadLocalEnv();pool=makePool();
    console.log(JSON.stringify(await importSqlite(pool,args[1],{apply:args[2]==='--apply'}),null,2));
  }catch(e){console.error(safeError(e));process.exitCode=1;}finally{await pool?.end();}
}
