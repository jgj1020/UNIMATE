// Local development API, integrated into Vite. Never expose this server publicly.
// Passwords: salted scrypt; opaque server-side sessions; per-account SQLite records.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { createAiServiceFromEnv, AiError } from './ai.mjs';

const derive = promisify(scrypt);
const COOKIE = 'unimate_session';
const TTL = 7 * 24 * 60 * 60;
const EMPTY = { profile:null, events:[], notes:[], meals:[], expenses:[], favorites:[], attempts:[], weeklyBudget:0 };
const sha = (s) => createHash('sha256').update(s).digest('hex');

class HttpError extends Error { constructor(status,message) { super(message); this.status=status; } }
function requireText(v,max=200) { return typeof v==='string' && v.trim().length>0 && v.length<=max; }
function optionalText(v,max=200) { return typeof v==='string' && v.length<=max; }
function id(v) { return requireText(v,100); }
function amount(v,max=100000000) { return Number.isInteger(v) && v>=0 && v<=max; }
function boolean(v) { return typeof v==='boolean'; }
function day(v) { return Number.isInteger(v) && v>=0 && v<=6; }
function iso(v) { return typeof v==='string' && v.length<=40 && !Number.isNaN(Date.parse(v)); }
function dateOnly(v) { return typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v; }
function isProfile(p) { return p === null || (p && requireText(p.nickname,24) && requireText(p.schoolId,100) && requireText(p.schoolName,70) && optionalText(p.campusArea,80) && requireText(p.department,60) && ['1','2','3','4','5+'].includes(p.grade) && requireText(p.assistantName,20)); }
function hasScope(v) { return v && id(v.id) && requireText(v.scope,500); }
function arr(v, max, check) { return Array.isArray(v) && v.length<=max && v.every(check); }
function uniqueIds(items) { return new Set(items.map(v=>v.id)).size === items.length; }
export function validateState(s) {
  if (!s || typeof s!=='object' || !isProfile(s.profile) || !amount(s.weeklyBudget) || (s.mealTaste!==undefined&&!['any','hearty','spicy','light','noodles','budget'].includes(s.mealTaste))) return false;
  if (!arr(s.events,1000,e=>hasScope(e)&&day(e.day)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)&&requireText(e.title,100)&&optionalText(e.detail,500)&&['class','break','personal','assignment'].includes(e.kind)&&Number.isInteger(e.durationMinutes)&&e.durationMinutes>=1&&e.durationMinutes<=1440&&(!e.dueDate||dateOnly(e.dueDate))&&(!e.date||(e.kind!=='assignment'&&dateOnly(e.date)&&((new Date(e.date+'T00:00:00Z').getUTCDay()+6)%7===e.day))))) return false;
  if (!arr(s.meals,500,m=>hasScope(m)&&requireText(m.name,100)&&amount(m.price)&&['rice','noodles','other'].includes(m.category)&&['campus','nearby'].includes(m.locationType)&&requireText(m.venue,120)&&optionalText(m.address,200)&&optionalText(m.detail,500))) return false;
  if (!arr(s.expenses,2000,e=>hasScope(e)&&requireText(e.name,100)&&amount(e.amount)&&dateOnly(e.date))) return false;
  if (!arr(s.notes,300,n=>hasScope(n)&&requireText(n.title,120)&&optionalText(n.subject,100)&&optionalText(n.content,20000)&&iso(n.updatedAt)&&(n.summary===undefined||optionalText(n.summary,3000))&&(n.generationSource===undefined||['ai','local'].includes(n.generationSource))&&arr(n.cards,200,c=>c&&id(c.id)&&requireText(c.question,500)&&requireText(c.answer,500)&&(c.evidence===undefined||optionalText(c.evidence,1000)))&&uniqueIds(n.cards))) return false;
  if (!arr(s.favorites,500,id)) return false;
  if (!arr(s.attempts,500,a=>hasScope(a)&&iso(a.finishedAt)&&amount(a.total,500)&&a.total>0&&amount(a.correct,500)&&a.correct<=a.total&&amount(a.points,1000000)&&amount(a.bestStreak,500)&&a.bestStreak<=a.total)) return false;
  return ['events','meals','expenses','notes','attempts'].every(k=>uniqueIds(s[k]));
}

function json(res,status,payload,headers={}) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});
  res.end(JSON.stringify(payload));
}
async function body(req) {
  if (!String(req.headers['content-type']||'').startsWith('application/json')) throw new HttpError(415,'JSON 요청만 허용됩니다.');
  let size=0;const parts=[];
  for await(const chunk of req){size+=chunk.length;if(size>3_000_000)throw new HttpError(413,'저장 가능한 데이터 크기를 넘었습니다.');parts.push(chunk);}
  try { const data=JSON.parse(Buffer.concat(parts).toString('utf8')); if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid');return data; } catch { throw new HttpError(400,'잘못된 요청입니다.'); }
}
function readToken(req) { return String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.split('=')[1] || ''; }
function emailOf(v) { return typeof v==='string'?v.trim().toLowerCase():''; }
function tokenCookie(value,maxAge) { return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`; }
function publicAccount(a) { return {id:a.id,email:a.email,name:a.name}; }
function record(a) { return { account:publicAccount(a), revision:a.revision, state:JSON.parse(a.state) }; }

export function createApi(dbPath=process.env.UNIMATE_DB_PATH || resolve('data/unimate.sqlite'),options={}) {
  const ai=options.ai||createAiServiceFromEnv();
  mkdirSync(dirname(dbPath),{recursive:true});
  const db=new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,state TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);`);
  const find= db.prepare('SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.hash=? AND s.expires>?');
  const byEmail=db.prepare('SELECT * FROM accounts WHERE email=?');
  const byId=db.prepare('SELECT * FROM accounts WHERE id=?');
  const deleteToken=db.prepare('DELETE FROM sessions WHERE hash=?');
  const clean=db.prepare('DELETE FROM sessions WHERE expires<=?');
  const getAccount=req=>{const token=readToken(req);return /^[a-f0-9]{64}$/.test(token)?find.get(sha(token),Date.now()):null;};

  async function handle(req,res) {
    try {
      const url=new URL(req.url||'/', 'http://localhost'); const path=url.pathname;
      const method=req.method;
      // No cross-origin write requests. Vite API remains same-origin.
      if (!['GET','HEAD','OPTIONS'].includes(method)) {
        const origin=req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403,'다른 출처의 요청은 허용되지 않습니다.');
      }
      if (method==='POST' && path==='/register') {
        const x=await body(req); const email=emailOf(x.email);
        if(!requireText(x.name,24)||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof x.password!=='string'||x.password.length<8||x.password.length>128) throw new HttpError(400,'이름, 이메일, 8자 이상의 비밀번호를 확인해 주세요.');
        if(byEmail.get(email))throw new HttpError(409,'이미 가입한 이메일입니다.');
        const salt=randomBytes(16).toString('hex'); const hash=Buffer.from(await derive(x.password,salt,64)).toString('hex');
        try { db.prepare('INSERT INTO accounts(id,email,name,salt,password_hash,state) VALUES(?,?,?,?,?,?)').run(randomUUID(),email,x.name.trim(),salt,hash,JSON.stringify(EMPTY)); }
        catch(e) { if(String(e.message).includes('UNIQUE'))throw new HttpError(409,'이미 가입한 이메일입니다.');throw e; }
        return json(res,201,{message:'회원가입이 완료되었습니다. 로그인해 주세요.'});
      }
      if (method==='POST' && path==='/login') {
        const x=await body(req),email=emailOf(x.email); if(!requireText(email,254)||typeof x.password!=='string'||x.password.length>128)throw new HttpError(400,'이메일과 비밀번호를 확인해 주세요.');
        const account=byEmail.get(email);
        const candidate=Buffer.from(await derive(x.password,account?.salt||'00000000000000000000000000000000',64));
        const valid=account && timingSafeEqual(candidate,Buffer.from(account.password_hash,'hex'));
        if(!valid)throw new HttpError(401,'이메일 또는 비밀번호가 일치하지 않습니다.');
        const old=readToken(req);if(old)deleteToken.run(sha(old));clean.run(Date.now());
        const token=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions(hash,account_id,expires) VALUES(?,?,?)').run(sha(token),account.id,Date.now()+TTL*1000);
        return json(res,200,record(account),{'Set-Cookie':tokenCookie(token,TTL)});
      }
      if(method==='POST'&&path==='/logout'){
        const token=readToken(req);if(token)deleteToken.run(sha(token));return json(res,200,{ok:true},{'Set-Cookie':tokenCookie('',0)});
      }
      if(method==='GET'&&path==='/session'){
        const account=getAccount(req);return json(res,200,account?record(account):null);
      }
      const account=getAccount(req);if(!account)throw new HttpError(401,'로그인이 필요합니다.');
      if(method==='GET'&&path==='/ai/status')return json(res,200,ai.status());
      if(method==='POST'&&path==='/ai/analyze'){
        const x=await body(req);return json(res,200,await ai.analyze(account.id,x.content,x.allowNonSensitive===true));
      }
      if(method==='POST'&&path==='/ai/chat'){
        const x=await body(req);
        const currentDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        if(ai.status().provider==='Gemini')return json(res,200,await ai.chat(account.id,x.question,[],{today:currentDate,timezone:'Asia/Seoul'},x.allowNonSensitive===true));
        const state=JSON.parse(account.state),p=state.profile;
        const scope=p?JSON.stringify([p.schoolId,p.schoolName.trim(),p.department.trim(),p.grade]):'';
        const mealScope=p?JSON.stringify([p.schoolId,p.schoolName.trim(),p.campusArea.trim()]):'';
        const today=currentDate;
        const date=new Date(today+'T00:00:00Z'),day=(date.getUTCDay()+6)%7;
        const start=new Date(date);start.setUTCDate(date.getUTCDate()-day);const end=new Date(start);end.setUTCDate(start.getUTCDate()+6);
        const weekStart=start.toISOString().slice(0,10),weekEnd=end.toISOString().slice(0,10);
        // Never forward account identity, email, session, raw lecture content or meal addresses.
        // Context comes only from the authenticated account and its active campus/department.
        const context={today,timezone:'Asia/Seoul',
          events:state.events.filter(e=>e.scope===scope).slice(0,50).map(({title,day,time,detail,kind,durationMinutes,date,dueDate})=>({title,day,time,detail:detail.slice(0,120),kind,durationMinutes,date,dueDate})),
          notes:state.notes.filter(n=>n.scope===scope).slice(0,10).map(({title,subject,summary,cards})=>({title,subject,summary:summary?.slice(0,500),cardCount:cards.length})),
          meals:state.meals.filter(m=>m.scope===mealScope).slice(0,20).map(({name,venue,price,category,locationType})=>({name,venue,price,category,locationType})),
          mealTaste:state.mealTaste,remainingWeeklyBudget:state.weeklyBudget?Math.max(0,state.weeklyBudget-state.expenses.filter(e=>e.date>=weekStart&&e.date<=weekEnd).reduce((n,e)=>n+e.amount,0)):null,
        };
        return json(res,200,await ai.chat(account.id,x.question,x.history??[],context));
      }
      if(method==='PUT'&&path==='/state'){
        const x=await body(req); if(!Number.isInteger(x.revision)||!validateState(x.state))throw new HttpError(400,'저장 데이터 형식을 확인해 주세요.');
        const result=db.prepare('UPDATE accounts SET state=?,revision=revision+1 WHERE id=? AND revision=?').run(JSON.stringify(x.state),account.id,x.revision);
        if(result.changes!==1)throw new HttpError(409,'다른 탭에서 데이터가 변경되었습니다. 페이지를 새로고침해 주세요.');
        return json(res,200,record(byId.get(account.id)));
      }
      return json(res,404,{message:'요청한 API가 없습니다.'});
    }catch(error){
      if(!(error instanceof HttpError)&&!(error instanceof AiError))console.error('UNIMATE API error:',error?.message||error);
      if(!res.headersSent)json(res,(error instanceof HttpError||error instanceof AiError)?error.status:500,{message:(error instanceof HttpError||error instanceof AiError)?error.message:'로컬 데이터 처리 중 오류가 발생했습니다.',...(error instanceof AiError&&error.code?{code:error.code}:{})});
    }
  }
  return {handle,close:()=>db.close()};
}
