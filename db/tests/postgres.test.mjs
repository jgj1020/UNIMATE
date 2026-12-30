import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID,randomBytes,scryptSync } from 'node:crypto';
import { mkdtemp,readFile,writeFile,mkdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { makePool,withUserTransaction,setUserContext } from '../../server/db/connection.mjs';
import { migrate,databaseStatus,provisionRoles } from '../../server/db/migrate.mjs';
import { importSqlite,readImportedAccount,readSqliteSnapshot } from '../../server/db/import-sqlite.mjs';
import { backupSqlite } from '../../server/db/backup.mjs';
import * as repo from '../../server/db/repository.mjs';

const testUrl=process.env.UNIMATE_TEST_DATABASE_URL;
const idA='a0000000-0000-4000-8000-000000000001',idB='b0000000-0000-4000-8000-000000000002';
const ts='2026-12-28T01:02:03.456Z';
const school=['daelim','대림대학교','소프트웨어학과','1'], campus=['daelim','대림대학교','안양'];
const otherSchool=['custom','테스트대학교','디자인학과','2'], otherCampus=['custom','테스트대학교','테스트 지역'];
const st=JSON.stringify(school), ca=JSON.stringify(campus), st2=JSON.stringify(otherSchool), ca2=JSON.stringify(otherCampus);
const password='test-fixture-only';
const card=(id='card-a')=>({id,question:'스택의 특징?',answer:'후입선출',evidence:'스택은 후입선출이다.'});
const note=(scope=st,id='note-a')=>({id,scope,title:'자료구조',subject:'전공',content:'스택은 후입선출이다.',cards:[card(),card('card-b')],updatedAt:ts,summary:'스택 요약',generationSource:'local'});
const event=(scope=st,id='event-a')=>({id,scope,day:0,time:'09:30',title:'자료구조 실습',detail:'',kind:'class',durationMinutes:90});
const meal=(scope=ca,id='meal-a')=>({id,scope,name:'테스트 식사',price:6500,category:'rice',locationType:'campus',venue:'테스트 식당',address:'',detail:''});
const expense=(scope=ca,id='expense-a')=>({id,scope,name:'식비',amount:6500,date:'2026-12-28'});
const attempt=(scope=st,id='attempt-a')=>({id,scope,finishedAt:ts,total:4,correct:3,points:150,bestStreak:2});
const empty=()=>({profile:null,events:[],notes:[],meals:[],expenses:[],favorites:[],attempts:[],weeklyBudget:0});
function account(id,email,state){
  const salt=randomBytes(16).toString('hex');
  return {id,email,name:'테스트',salt,password_hash:scryptSync(password,salt,64).toString('hex'),revision:7,state};
}
const a=account(idA,'a@example.test',{
  ...empty(),profile:{nickname:'학생',schoolId:school[0],schoolName:school[1],campusArea:campus[2],department:school[2],grade:school[3],assistantName:'유니'},
  events:[event(),{...event(st,'dated'),day:1,date:'2026-12-29',kind:'personal'},{...event(st2,'assignment'),day:2,kind:'assignment',dueDate:'2026-12-30'}],
  notes:[note(),note(st2,'note-b')],meals:[meal(),meal(ca2,'meal-b')],expenses:[expense(),{...expense(ca2,'expense-b'),amount:3500},{...expense(ca,'expense-old'),date:'2026-12-27'}],
  favorites:['meal-b','meal-a'],attempts:[attempt(),attempt(st2,'attempt-b')],weeklyBudget:20000,mealTaste:'any'
});
const b=account(idB,'b@example.test',{...empty(),notes:[note(st2)],meals:[meal(ca2)]});
async function makeSqlite(file,accounts){
  const db=new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,state TEXT NOT NULL,revision INTEGER NOT NULL);CREATE TABLE sessions(hash TEXT PRIMARY KEY,account_id TEXT NOT NULL,expires INTEGER NOT NULL);');
  for(const x of accounts)db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?,?)').run(x.id,x.email,x.name,x.salt,x.password_hash,JSON.stringify(x.state),x.revision);
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('test-session',accounts[0].id,Date.now()+100000);
  return db;
}
const verifyCode=code=>e=>e.code===code;
test('PostgreSQL 17 integration — disposable empty database only',async t=>{
  assert.ok(testUrl,'UNIMATE_TEST_DATABASE_URL must point to a dedicated empty unimate_test* database.');
  const pool=makePool(testUrl),dir=await mkdtemp(join(tmpdir(),'unimate-sql-test-'));
  t.after(async()=>{await pool.end();await rm(dir,{recursive:true,force:true});});
  const info=(await pool.query("SELECT current_database() AS db, current_setting('server_version') AS version, to_regnamespace('unimate') IS NOT NULL AS existing")).rows[0];
  assert.match(info.db,/^unimate_test[a-zA-Z0-9_]*$/,'Refusing to change a non-test database.');
  assert.equal(info.existing,false,'Refusing to change a database with existing unimate schema.');
  t.diagnostic('Actual database: PostgreSQL '+info.version);
  const roleTx=async(role,user,work)=>{
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      assert.ok(['unimate_app','unimate_auth'].includes(role));
      await client.query('SET LOCAL ROLE '+role);
      if(user)await setUserContext(client,user);
      const result=await work(client);await client.query('COMMIT');return result;
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  };
  const app=(id,fn)=>roleTx('unimate_app',id,fn), auth=fn=>roleTx('unimate_auth',null,fn);
  const count=async table=>(await pool.query('SELECT count(*)::int AS n FROM unimate.'+table)).rows[0].n;
  const migrateDir=pathToFileURL(join(dir,'migrations')+'/');
  const initial=await readFile(new URL('../migrations/001_initial.sql',import.meta.url),'utf8');
  await t.test('01 migrations: create 17 tables, 3 views; replay and grant roles twice',async()=>{
    assert.deepEqual((await migrate(pool)).applied,['001_initial.sql']);
    assert.deepEqual((await migrate(pool)).applied,[]);
    const status=await databaseStatus(pool);
    assert.equal(status.tables,17);assert.equal(status.consistent,true);assert.deepEqual(status.pending,[]);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM pg_views WHERE schemaname='unimate'")).rows[0].n,3);
    assert.equal(await count('universities'),0);
    await provisionRoles(pool);await provisionRoles(pool);
  });
  await t.test('02 migration checksum drift and broken migration rollback',async()=>{
    await mkdir(migrateDir);
    const file=new URL('001_initial.sql',migrateDir);
    await writeFile(file,initial+'\n-- changed');
    await assert.rejects(migrate(pool,migrateDir),/체크섬/);
    await writeFile(file,initial.replace(/\n/g,'\r\n'));
    assert.deepEqual((await migrate(pool,migrateDir)).applied,[]);
    await writeFile(file,initial);
    await writeFile(new URL('002_bad.sql',migrateDir),'CREATE TABLE unimate.must_rollback(id int); SELECT * FROM unimate.no_such_table;');
    await assert.rejects(migrate(pool,migrateDir),verifyCode('42P01'));
    assert.equal((await pool.query("SELECT to_regclass('unimate.must_rollback') AS obj")).rows[0].obj,null);
    assert.equal(await count('schema_migrations'),1);
  });
  const source=join(dir,'source.sqlite'),backup=join(dir,'backup.sqlite');
  await t.test('03 consistent SQLite backup and no overwrite, including WAL',async()=>{
    const db=await makeSqlite(source,[a,b]);
    try{assert.equal((await backupSqlite(source,backup)).verified,true);
      assert.deepEqual(readSqliteSnapshot(backup),[a,b]);await assert.rejects(backupSqlite(source,backup),/이미/);
      assert.deepEqual(readSqliteSnapshot(source),[a,b]);}
    finally{db.close();}
  });
  await t.test('04 reject orphan favorites without modifying target',async()=>{
    const bad=join(dir,'orphan.sqlite');const db=await makeSqlite(bad,[a,{...b,state:{...b.state,favorites:['missing']}}]);db.close();
    await assert.rejects(importSqlite(pool,bad,{apply:true}),/찜한 메뉴/);
    assert.equal(await count('users'),0);assert.equal(await count('import_runs'),0);
  });
  await t.test('05 rollback whole import when a later account fails SQL constraint',async()=>{
    const bad=join(dir,'invalid-email.sqlite');const db=await makeSqlite(bad,[a,{...b,email:'b@@example.test'}]);db.close();
    await assert.rejects(importSqlite(pool,bad,{apply:true}),/계정 2번 이전 검증 실패/);
    assert.equal(await count('users'),0);assert.equal(await count('notes'),0);assert.equal(await count('import_runs'),0);
  });
  await t.test('06 dry run round trip preserves records but commits nothing',async()=>{
    const r=await importSqlite(pool,backup);
    assert.equal(r.mode,'DRY_RUN_ROLLED_BACK');assert.equal(r.roundTripVerified,true);assert.equal(r.counts.accounts,2);assert.equal(r.counts.studyCards,6);
    assert.equal(await count('users'),0);assert.equal(await count('notes'),0);assert.equal(await count('import_runs'),0);
  });
  await t.test('07 apply migration preserves every field, hash, old revision and order; old sessions not copied',async()=>{
    const r=await importSqlite(pool,backup,{apply:true});
    assert.equal(r.mode,'APPLIED');assert.equal(r.sessionsMigrated,0);
    assert.equal(await count('users'),2);assert.equal(await count('user_profiles'),2);assert.equal(await count('sessions'),0);assert.equal(await count('import_runs'),1);
    const client=await pool.connect();
    try{await client.query('BEGIN');for(const original of [a,b])assert.deepEqual(await readImportedAccount(client,original.id),original);await client.query('ROLLBACK');}
    finally{client.release();}
    const row=await auth(c=>repo.findAccountForAuth(c,a.email));
    assert.equal(row.password_hash,scryptSync(password,row.password_salt,64).toString('hex'));
    assert.deepEqual(readSqliteSnapshot(source),[a,b]);
    await assert.rejects(importSqlite(pool,backup,{apply:true}),/덮어쓰지/);
    assert.equal(await count('users'),2);
  });
  let studyA,studyB,campusA;
  await t.test('08 account contexts, row-level read isolation, invoker view and no context default denial',async()=>{
    await app(idA,async c=>{
      studyA=(await c.query('SELECT id FROM unimate.study_contexts WHERE legacy_scope=$1',[st])).rows[0].id;
      campusA=(await c.query('SELECT id FROM unimate.campus_contexts WHERE legacy_scope=$1',[ca])).rows[0].id;
      assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.notes')).rows[0].n,2);
      assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.notes WHERE user_id=$1',[idB])).rows[0].n,0);
      assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.note_card_counts')).rows[0].n,2);
      assert.equal((await repo.listRecords(c,'notes',studyA)).length,1);
    });
    await app(idB,async c=>{
      studyB=(await c.query('SELECT id FROM unimate.study_contexts WHERE legacy_scope=$1',[st2])).rows[0].id;
      assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.notes')).rows[0].n,1);
      assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.note_card_counts')).rows[0].n,1);
    });
    await app(null,async c=>assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.notes')).rows[0].n,0));
  });
  await t.test('09 cross-owner writes, references, and privileged table reads denied',async()=>{
    await assert.rejects(app(idA,c=>repo.createRecord(c,'notes',{study_context_id:studyB,title:'forbidden'})),verifyCode('23503'));
    await assert.rejects(app(idA,c=>c.query('INSERT INTO unimate.notes(user_id,study_context_id,title) VALUES($1,$2,$3)',[idB,studyB,'forbidden'])),verifyCode('42501'));
    await app(idA,async c=>{
      assert.equal((await c.query('UPDATE unimate.notes SET title=$1 WHERE user_id=$2',['forbidden',idB])).rowCount,0);
      assert.equal((await c.query('DELETE FROM unimate.notes WHERE user_id=$1',[idB])).rowCount,0);
    });
    await assert.rejects(app(idA,c=>c.query('SELECT password_hash FROM unimate.users')),verifyCode('42501'));
    await assert.rejects(app(idA,c=>c.query('SELECT * FROM unimate.sessions')),verifyCode('42501'));
    await assert.rejects(auth(c=>c.query('SELECT * FROM unimate.notes')),verifyCode('42501'));
    await assert.rejects(app(idA,c=>c.query("INSERT INTO unimate.universities(name) VALUES('test')")),verifyCode('42501'));
  });
  await t.test('10 transaction context is reset after success and rollback',async()=>{
    await withUserTransaction(pool,idA,async c=>{
      await c.query('SET LOCAL ROLE unimate_app');
      assert.equal((await c.query('SELECT unimate.current_user_id() AS id')).rows[0].id,idA);
    });
    await assert.rejects(withUserTransaction(pool,idB,async()=>{throw Error('rollback');}),/rollback/);
    await app(null,async c=>assert.equal((await c.query('SELECT unimate.current_user_id() AS id')).rows[0].id,null));
  });
  await t.test('11 profile/context CRUD coherent school selection, compare and swap',async()=>{
    await app(idB,async c=>{
      const s=await repo.createStudyContext(c,{schoolKey:school[0],schoolName:school[1],departmentName:school[2],grade:school[3]});
      assert.equal((await repo.createStudyContext(c,{schoolKey:school[0],schoolName:school[1],departmentName:school[2],grade:school[3]})).id,s.id);
      const cm=await repo.createCampusContext(c,{schoolKey:campus[0],schoolName:campus[1],campusArea:campus[2]});
      const profile=await repo.ensureProfile(c);assert.equal(profile.nickname,null);
      assert.equal((await repo.weeklySpending(c,'2026-12-28')).remaining,null);
      const updated=await repo.updateProfile(c,profile.revision,{nickname:'학생 B',assistant_name:'유니',current_study_context_id:s.id,current_campus_context_id:cm.id,school_key:school[0],school_name:school[1],weekly_budget:12000});
      assert.equal(updated.revision,1);assert.equal(await repo.updateProfile(c,0,{weekly_budget:1}),null);
    });
    await assert.rejects(app(idB,c=>repo.updateProfile(c,1,{current_campus_context_id:campusA})),verifyCode('23503'));
  });
  await t.test('12 event CRUD and stale revisions; UI date constraints',async()=>{
    const ev=await app(idA,c=>repo.createRecord(c,'events',{study_context_id:studyA,title:'새 일정',kind:'class',day:0,start_time:'10:00',duration_minutes:60}));
    const updated=await app(idA,c=>repo.updateRecord(c,'events',ev.id,ev.revision,{title:'수정 일정'}));
    assert.equal(updated.revision,1);
    await app(idA,async c=>{
      assert.equal(await repo.updateRecord(c,'events',ev.id,0,{title:'stale'}),null);
      assert.equal(await repo.deleteRecord(c,'events',ev.id,0),false);
      assert.equal((await repo.getRecord(c,'events',ev.id)).title,'수정 일정');
      assert.equal(await repo.deleteRecord(c,'events',ev.id,1),true);
    });
    for(const patch of [{day:0,event_date:'2026-12-29'}, {kind:'assignment'}, {duration_minutes:0}]){
      await assert.rejects(app(idA,c=>repo.createRecord(c,'events',{study_context_id:studyA,title:'invalid',kind:'class',day:0,start_time:'10:00',duration_minutes:60,...patch})),verifyCode('23514'));
    }
  });
  await t.test('13 note/card atomic create, duplicate rollback, stale updates and cascade delete',async()=>{
    const n=await app(idA,c=>repo.createNoteWithCards(c,{study_context_id:studyA,title:'새 노트'},[{question:'Q',answer:'A',id:'same'}]));
    await assert.rejects(app(idA,c=>repo.createNoteWithCards(c,{id:'rollback-note',study_context_id:studyA,title:'invalid'},[{question:'q',answer:'a',id:'dupe'},{question:'q2',answer:'a2',id:'dupe'}])),verifyCode('23505'));
    await app(idA,async c=>{
      assert.equal(await repo.getRecord(c,'notes','rollback-note'),null);
      const updated=await repo.updateNoteWithCards(c,n.id,0,{},[{question:'new',answer:'new answer'}]);
      assert.equal(updated.revision,1);
      assert.equal(await repo.updateNoteWithCards(c,n.id,0,{title:'stale'},[]),null);
      assert.equal((await repo.listCards(c,n.id))[0].question,'new');
      assert.equal((await repo.getRecord(c,'notes','note-a')).revision,0);
    });
    await assert.rejects(app(idA,c=>repo.updateNoteWithCards(c,n.id,1,{title:'rollback'},[{id:'d',question:'q',answer:'a'},{id:'d',question:'x',answer:'y'}])),verifyCode('23505'));
    await app(idA,async c=>{
      assert.equal((await repo.getRecord(c,'notes',n.id)).title,'새 노트');
      assert.equal((await repo.listCards(c,n.id))[0].question,'new');
      assert.equal(await repo.deleteRecord(c,'notes',n.id,1),true);
      assert.equal((await repo.listCards(c,n.id)).length,0);
    });
  });
  await t.test('14 independent notes update concurrently, same revision admits only one writer',async()=>{
    const [a1,a2]=await Promise.all([
      app(idA,c=>repo.updateRecord(c,'notes','note-a',0,{title:'parallel A'})),
      app(idA,c=>repo.updateRecord(c,'notes','note-b',0,{title:'parallel B'}))
    ]);assert.ok(a1&&a2);
    const results=await Promise.all([app(idA,c=>repo.updateRecord(c,'notes','note-a',1,{title:'writer 1'})),app(idA,c=>repo.updateRecord(c,'notes','note-a',1,{title:'writer 2'}))]);
    assert.equal(results.filter(Boolean).length,1);
  });
  await t.test('15 meals, favorites, expense sums and invalid money',async()=>{
    const m=await app(idA,c=>repo.createRecord(c,'meals',{campus_context_id:campusA,name:'테스트',price:5000,category:'rice',location_type:'nearby',venue:'테스트'}));
    await app(idA,async c=>{
      await repo.setFavorite(c,m.id,true);await repo.setFavorite(c,m.id,true);
      assert.equal((await repo.listFavorites(c)).filter(x=>x===m.id).length,1);
      assert.equal(await repo.deleteRecord(c,'meals',m.id,0),true);
      assert.ok(!(await repo.listFavorites(c)).includes(m.id));
      const sum=await repo.weeklySpending(c,'2026-12-28');
      assert.equal(Number(sum.spent),10000);assert.equal(Number(sum.remaining),10000);
      const x=await repo.createRecord(c,'expenses',{campus_context_id:campusA,name:'추가 식비',amount:2000,expense_date:'2026-12-29'});
      assert.equal(Number((await repo.weeklySpending(c,'2026-12-28')).spent),12000);
      await repo.deleteRecord(c,'expenses',x.id,0);
    });
    await assert.rejects(app(idA,c=>repo.createRecord(c,'expenses',{campus_context_id:campusA,name:'invalid',amount:-1,expense_date:'2026-12-28'})),verifyCode('23514'));
    await assert.rejects(app(idA,c=>repo.setFavorite(c,'not-owned',true)),verifyCode('23503'));
  });
  await t.test('16 quiz progress/XP and invalid scores; AI metrics without content',async()=>{
    await app(idA,async c=>{
      await repo.recordAttempt(c,{study_context_id:studyA,finished_at:ts,total:2,correct:2,points:100,best_streak:2});
      const progress=await repo.learningProgress(c,studyA);
      assert.equal(progress.attempts,2);assert.equal(Number(progress.xp),250);
      assert.equal((await repo.listAttempts(c,studyA)).length,2);
      await repo.writeAiMetric(c,{provider:'gemini',model:'test-model',operation:'lecture',httpStatus:200,durationMs:42});
    });
    await assert.rejects(app(idA,c=>repo.recordAttempt(c,{study_context_id:studyA,finished_at:ts,total:1,correct:2,points:100,best_streak:2})),verifyCode('23514'));
    await app(idB,async c=>assert.equal((await c.query('SELECT count(*)::int AS n FROM unimate.ai_request_metrics')).rows[0].n,0));
  });
  await t.test('17 separate auth service: normalized/unique email, hashed sessions, expiry/revoke',async()=>{
    const u=await auth(c=>repo.registerAccount(c,{name:'테스트',email:' NEW@EXAMPLE.TEST ',passwordSalt:a.salt,passwordHash:a.password_hash}));
    assert.equal(u.email,'new@example.test');assert.equal(u.password_hash,undefined);
    await assert.rejects(auth(c=>repo.registerAccount(c,{name:'테스트',email:'new@example.test',passwordSalt:a.salt,passwordHash:a.password_hash})),verifyCode('23505'));
    const tokenHash=randomBytes(32).toString('hex'),oldHash=randomBytes(32).toString('hex');
    await auth(async c=>{
      await repo.createSession(c,{tokenHash,userId:u.id,expiresAt:new Date(Date.now()+60000)});
      assert.equal((await repo.findSession(c,tokenHash)).id,u.id);
      await c.query("INSERT INTO unimate.sessions(token_hash,user_id,created_at,expires_at) VALUES($1,$2,now()-interval '2 hours',now()-interval '1 hour')",[oldHash,u.id]);
      assert.equal(await repo.findSession(c,oldHash),null);assert.equal(await repo.purgeExpiredSessions(c),1);
      assert.equal(await repo.revokeSession(c,tokenHash),true);assert.equal(await repo.findSession(c,tokenHash),null);
    });
  });
});
