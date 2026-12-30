// Parameterized PostgreSQL query layer. All personal operations must run in withUserTransaction
// after authentication, with the isolated unimate_app role. No raw SQL or table names from users.
import { randomUUID } from 'node:crypto';
const own='unimate.current_user_id()';
const definitions=Object.freeze({
  events:{columns:['study_context_id','title','detail','kind','day','start_time','duration_minutes','event_date','due_date','sort_order'],scope:'study_context_id',order:'sort_order,id'},
  notes:{columns:['study_context_id','title','subject','content','summary','generation_source','sort_order'],scope:'study_context_id',order:'sort_order,id'},
  meals:{columns:['campus_context_id','name','price','category','location_type','venue','address','detail','sort_order'],scope:'campus_context_id',order:'sort_order,id'},
  expenses:{columns:['campus_context_id','name','amount','expense_date','sort_order'],scope:'campus_context_id',order:'sort_order,id'},
});
function definition(table){
  if(!Object.hasOwn(definitions,table))throw new Error('지원하지 않는 레코드 종류');
  return definitions[table];
}
function selectedFields(data,allowed){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('레코드 형식을 확인하세요.');
  const entries=Object.entries(data);
  if(entries.some(([k,v])=>!allowed.includes(k)||v===undefined))throw new Error('허용되지 않은 필드가 있습니다.');
  return entries;
}
function validRevision(revision){if(!Number.isSafeInteger(revision)||revision<0)throw new Error('레코드 revision이 필요합니다.');}
export async function listRecords(client,table,scopeId){
  const def=definition(table);
  return (await client.query(`SELECT * FROM unimate.${table} WHERE user_id=${own} AND ${def.scope}=$1 ORDER BY ${def.order}`,[scopeId])).rows;
}
export async function getRecord(client,table,id){
  definition(table);
  return (await client.query(`SELECT * FROM unimate.${table} WHERE user_id=${own} AND id=$1`,[id])).rows[0]??null;
}
export async function createRecord(client,table,data){
  const def=definition(table);
  const entries=selectedFields(data,['id',...def.columns]);
  if(!entries.length)throw new Error('등록할 필드가 없습니다.');
  const columns=entries.map(([k])=>k),values=entries.map(([,v])=>v);
  return (await client.query(`INSERT INTO unimate.${table}(user_id,${columns.join(',')}) VALUES(${own},${values.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING *`,values)).rows[0];
}
export async function updateRecord(client,table,id,revision,patch){
  validRevision(revision);
  const def=definition(table),entries=selectedFields(patch,def.columns);
  if(!entries.length)throw new Error('수정할 필드가 없습니다.');
  const values=entries.map(([,v])=>v),sets=entries.map(([k],i)=>k+'=$'+(i+1));
  // Revision is advanced by the database trigger, not by the client.
  return (await client.query(`UPDATE unimate.${table} SET ${sets.join(',')} WHERE user_id=${own} AND id=$${values.length+1} AND revision=$${values.length+2} RETURNING *`,[...values,id,revision])).rows[0]??null;
}
export async function deleteRecord(client,table,id,revision){
  definition(table);validRevision(revision);
  return (await client.query(`DELETE FROM unimate.${table} WHERE user_id=${own} AND id=$1 AND revision=$2`,[id,revision])).rowCount===1;
}
export async function createStudyContext(client,{schoolKey,schoolName,departmentName,grade,universityId=null,departmentId=null}){
  const scope=JSON.stringify([schoolKey,schoolName,departmentName,grade]);
  const inserted=await client.query(`INSERT INTO unimate.study_contexts(user_id,legacy_scope,school_key,school_name,department_name,grade,university_id,department_id)
    VALUES(${own},$1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,legacy_scope) DO NOTHING RETURNING *`,[scope,schoolKey,schoolName,departmentName,grade,universityId,departmentId]);
  if(inserted.rowCount)return inserted.rows[0];
  const row=(await client.query('SELECT * FROM unimate.study_contexts WHERE user_id=unimate.current_user_id() AND legacy_scope=$1',[scope])).rows[0];
  if(!row)throw new Error('학습 범위를 가져오지 못했습니다.');
  return row;
}
export async function createCampusContext(client,{schoolKey,schoolName,campusArea='',universityId=null}){
  const scope=JSON.stringify([schoolKey,schoolName,campusArea]);
  const inserted=await client.query(`INSERT INTO unimate.campus_contexts(user_id,legacy_scope,school_key,school_name,campus_area,university_id)
    VALUES(${own},$1,$2,$3,$4,$5) ON CONFLICT(user_id,legacy_scope) DO NOTHING RETURNING *`,[scope,schoolKey,schoolName,campusArea,universityId]);
  if(inserted.rowCount)return inserted.rows[0];
  const row=(await client.query('SELECT * FROM unimate.campus_contexts WHERE user_id=unimate.current_user_id() AND legacy_scope=$1',[scope])).rows[0];
  if(!row)throw new Error('캠퍼스 범위를 가져오지 못했습니다.');
  return row;
}
export async function ensureProfile(client){
  await client.query(`INSERT INTO unimate.user_profiles(user_id) VALUES(${own}) ON CONFLICT(user_id) DO NOTHING`);
  return (await client.query(`SELECT * FROM unimate.user_profiles WHERE user_id=${own}`)).rows[0];
}
export async function updateProfile(client,revision,patch){
  validRevision(revision);
  const entries=selectedFields(patch,['nickname','assistant_name','current_study_context_id','current_campus_context_id','school_key','school_name','weekly_budget','meal_taste']);
  if(!entries.length)throw new Error('수정할 프로필 필드가 없습니다.');
  const values=entries.map(([,v])=>v);
  return (await client.query(`UPDATE unimate.user_profiles SET ${entries.map(([k],i)=>k+'=$'+(i+1)).join(',')} WHERE user_id=${own} AND revision=$${values.length+1} RETURNING *`,[...values,revision])).rows[0]??null;
}
export async function listCards(client,noteId){
  return (await client.query(`SELECT * FROM unimate.study_cards WHERE user_id=${own} AND note_id=$1 ORDER BY position`,[noteId])).rows;
}
async function insertCards(client,noteId,cards){
  if(!Array.isArray(cards)||cards.length>200)throw new Error('복습 카드 수를 확인하세요.');
  for(const [i,card] of cards.entries()){
    selectedFields(card,['id','question','answer','evidence']);
    await client.query(`INSERT INTO unimate.study_cards(user_id,note_id,id,question,answer,evidence,position) VALUES(${own},$1,$2,$3,$4,$5,$6)`,[noteId,card.id??randomUUID(),card.question,card.answer,card.evidence??null,i]);
  }
}
// Use the same transaction for a note and its cards. A stale revision must not delete/replace any cards.
export async function createNoteWithCards(client,note,cards){
  const created=await createRecord(client,'notes',note);
  await insertCards(client,created.id,cards);
  return created;
}
export async function updateNoteWithCards(client,id,revision,patch,cards){
  validRevision(revision);
  const entries=selectedFields(patch,definitions.notes.columns);
  const updated=entries.length?await updateRecord(client,'notes',id,revision,patch):
    (await client.query(`UPDATE unimate.notes SET updated_at=updated_at WHERE user_id=${own} AND id=$1 AND revision=$2 RETURNING *`,[id,revision])).rows[0]??null;
  if(!updated)return null;
  await client.query(`DELETE FROM unimate.study_cards WHERE user_id=${own} AND note_id=$1`,[id]);
  await insertCards(client,id,cards);
  return updated;
}
export async function setFavorite(client,mealId,enabled){
  if(enabled)await client.query(`INSERT INTO unimate.favorites(user_id,meal_id) VALUES(${own},$1) ON CONFLICT DO NOTHING`,[mealId]);
  else await client.query(`DELETE FROM unimate.favorites WHERE user_id=${own} AND meal_id=$1`,[mealId]);
}
export async function listFavorites(client){
  return (await client.query(`SELECT meal_id FROM unimate.favorites WHERE user_id=${own} ORDER BY sort_order,meal_id`)).rows.map(r=>r.meal_id);
}
export async function recordAttempt(client,attempt){
  selectedFields(attempt,['id','study_context_id','finished_at','total','correct','points','best_streak','sort_order']);
  return (await client.query(`INSERT INTO unimate.quiz_attempts(user_id,id,study_context_id,finished_at,total,correct,points,best_streak,sort_order)
    VALUES(${own},$1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[attempt.id??randomUUID(),attempt.study_context_id,attempt.finished_at,attempt.total,attempt.correct,attempt.points,attempt.best_streak,attempt.sort_order??0])).rows[0];
}
export async function listAttempts(client,contextId){
  return (await client.query(`SELECT * FROM unimate.quiz_attempts WHERE user_id=${own} AND study_context_id=$1 ORDER BY finished_at DESC,id`,[contextId])).rows;
}
export async function learningProgress(client,contextId){
  return (await client.query(`SELECT * FROM unimate.quiz_progress WHERE user_id=${own} AND study_context_id=$1`,[contextId])).rows[0]??null;
}
export async function weeklySpending(client,weekStart){
  if(typeof weekStart!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(weekStart))throw new Error('주간 시작 날짜를 확인하세요.');
  // Same as existing app: weekly budget/expenses are for the whole account, not only the current campus.
  return (await client.query(`SELECT p.weekly_budget AS budget,coalesce(w.spent,0)::bigint AS spent,
    CASE WHEN p.weekly_budget=0 THEN NULL ELSE greatest(0,p.weekly_budget-coalesce(w.spent,0))::bigint END AS remaining
    FROM unimate.user_profiles p LEFT JOIN unimate.weekly_expenses w ON w.user_id=p.user_id AND w.week_start=$1::date
    WHERE p.user_id=${own}`,[weekStart])).rows[0]??null;
}
export async function writeAiMetric(client,{provider,model=null,operation,httpStatus=null,durationMs,inputTokens=null,outputTokens=null}){
  await client.query(`INSERT INTO unimate.ai_request_metrics(user_id,provider,model,operation,http_status,duration_ms,input_tokens,output_tokens)
    VALUES(${own},$1,$2,$3,$4,$5,$6,$7)`,[provider,model,operation,httpStatus,durationMs,inputTokens,outputTokens]);
}
// Credentials and sessions are available ONLY to the distinct trusted auth role.
// Inputs are already salted/hashed by the auth service; this layer never accepts raw passwords/tokens.
export async function registerAccount(client,{email,name,passwordSalt,passwordHash,id=randomUUID()}){
  return (await client.query('INSERT INTO unimate.users(id,email,name,password_salt,password_hash) VALUES($1,lower(btrim($2)),$3,$4,$5) RETURNING id,email,name',[id,email,name,passwordSalt,passwordHash])).rows[0];
}
export async function findAccountForAuth(client,email){
  return (await client.query('SELECT id,email,name,password_scheme,password_salt,password_hash FROM unimate.users WHERE email=lower(btrim($1))',[email])).rows[0]??null;
}
export async function createSession(client,{tokenHash,userId,expiresAt}){
  await client.query('INSERT INTO unimate.sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)',[tokenHash,userId,expiresAt]);
}
export async function findSession(client,tokenHash){
  return (await client.query('SELECT u.id,u.email,u.name,s.expires_at FROM unimate.sessions s JOIN unimate.users u ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()',[tokenHash])).rows[0]??null;
}
export async function revokeSession(client,tokenHash){
  return (await client.query('DELETE FROM unimate.sessions WHERE token_hash=$1',[tokenHash])).rowCount===1;
}
export async function purgeExpiredSessions(client){
  return (await client.query('DELETE FROM unimate.sessions WHERE expires_at<=now()')).rowCount;
}
