import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createAiService,createAiServiceFromEnv,validateAiEvent } from '../ai.mjs';
import { createApi } from '../api.mjs';
const lecture='프로세스는 실행 중인 프로그램이다. 스레드는 작업 실행 단위이다.';
const generated={title:'운영체제',summary:'프로세스와 스레드의 개념',cards:[
 {question:'프로세스란?',answer:'실행 중인 프로그램',evidence:'프로세스는 실행 중인 프로그램이다.'},
 {question:'원문에 없는 문제',answer:'거짓',evidence:'원문에 존재하지 않는 문장'}
]};
const completed=v=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(v)}]}]});
const emptyEvent={title:'동아리 모임',detail:'학생회관',kind:'personal',day:1,time:'14:00',durationMinutes:60,date:'2027-01-05',dueDate:null};
test('Responses API request, server-only key, strict schema and source-grounded cards',async()=>{
 let call;
 const ai=createAiService({apiKey:'unit-test-placeholder',fetchImpl:async(url,options)=>{call={url,...options,body:JSON.parse(options.body)};return completed(generated);}});
 assert.equal(ai.status().configured,true);assert.equal(Object.hasOwn(ai.status(),'apiKey'),false);
 const out=await ai.analyze('account',lecture);
 assert.equal(call.url,'https://api.openai.com/v1/responses');assert.equal(call.headers.Authorization,'Bearer unit-test-placeholder');
 assert.equal(call.body.store,false);assert.equal(call.body.text.format.strict,true);assert.equal(call.body.text.format.type,'json_schema');
 assert.deepEqual(JSON.parse(call.body.input),{lecture});assert.equal(out.cards.length,1);assert.equal(out.cards[0].evidence,generated.cards[0].evidence);assert.equal(out.source,'ai');
});
test('no key, oversized input, refusal, invalid output and upstream auth errors are handled',async()=>{
 const noKey=createAiService({fetchImpl:()=>{throw Error('must not call');}});
 assert.equal(noKey.status().configured,false);await assert.rejects(noKey.analyze('a',lecture),{status:503});
 const make=fn=>createAiService({apiKey:'fake',fetchImpl:fn});
 await assert.rejects(make(()=>completed(generated)).analyze('a','x'.repeat(20001)),{status:400});
 await assert.rejects(make(()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'refusal',refusal:'no'}]}]})).analyze('a',lecture),{status:422});
 await assert.rejects(make(()=>completed({...generated,cards:[generated.cards[1]]})).analyze('a',lecture),{status:422});
 await assert.rejects(make(()=>Response.json({status:'incomplete',output:[]})).analyze('a',lecture),{status:502});
 await assert.rejects(make(()=>new Response('SECRET diagnostic',{status:401})).analyze('a',lecture),e=>e.status===503&&!e.message.includes('SECRET'));
 await assert.rejects(make(()=>{throw new DOMException('timeout','TimeoutError')}).analyze('a',lecture),{status:504});
});
test('calendar proposal validation: one-time vs repeated vs due date',()=>{
 assert.equal(validateAiEvent(emptyEvent).date,'2027-01-05');
 assert.equal(validateAiEvent({...emptyEvent,date:null}).date,undefined);
 assert.equal(validateAiEvent({...emptyEvent,kind:'assignment',date:null,dueDate:'2027-01-05'}).dueDate,'2027-01-05');
 assert.throws(()=>validateAiEvent({...emptyEvent,day:0}),{status:502});
 assert.throws(()=>validateAiEvent({...emptyEvent,date:'2027-02-30'}),{status:502});
 assert.throws(()=>validateAiEvent({...emptyEvent,time:'25:00'}),{status:502});
});
test('AI concurrency and request limit prevent duplicate or excessive requests',async()=>{
 let done;const pending=new Promise(r=>{done=r});
 const ai=createAiService({apiKey:'fake',fetchImpl:()=>pending});
 const first=ai.analyze('a',lecture);await assert.rejects(ai.analyze('a',lecture),{status:429});done(completed(generated));await first;
 const capped=createAiService({apiKey:'fake',fetchImpl:()=>completed(generated)});
 for(let i=0;i<30;i++)await capped.analyze('a',lecture);
 await assert.rejects(capped.analyze('a',lecture),{status:429});
 await capped.analyze('b',lecture);
});
test('authenticated HTTP AI routes isolate accounts, omit raw notes and never save proposals automatically',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'unimate-ai-'));let outgoing;
 const ai=createAiService({apiKey:'fake-server-key',fetchImpl:async(_url,request)=>{
  outgoing=JSON.parse(JSON.parse(request.body).input);
  return completed(outgoing.lecture?generated:{answer:'일정 등록 제안이에요.',event:emptyEvent});
 }});
 const api=createApi(join(dir,'test.sqlite'),{ai});
 const app=createServer((req,res)=>{req.url=req.url.replace(/^\/api/,'');void api.handle(req,res);});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.address().port+'/api';
 const request=(path,method='GET',data,cookie)=>fetch(base+path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
 try{
  assert.equal((await request('/ai/status')).status,401);
  assert.equal((await request('/ai/chat','POST',{question:'안녕'})).status,401);
  const createUser=async(email,secret)=>{
   assert.equal((await request('/register','POST',{email,name:'Test User',password:'FakePassword!'})).status,201);
   const res=await request('/login','POST',{email,password:'FakePassword!'});assert.equal(res.status,200);
   const cookie=res.headers.get('set-cookie').split(';')[0],s=await res.json(),p={nickname:'Test User',schoolId:'daelim',schoolName:'대림대학교',campusArea:'안양',department:'SW',grade:'1',assistantName:'유니'};
   const scope=JSON.stringify([p.schoolId,p.schoolName,p.department,p.grade]),other=JSON.stringify(['other','다른대','SW','1']);
   const state={...s.state,profile:p,events:[{id:'e',scope,day:1,time:'09:00',title:secret,detail:'',kind:'class',durationMinutes:60},{id:'hidden',scope:other,day:1,time:'09:00',title:'CROSS_SCOPE_SECRET',detail:'',kind:'class',durationMinutes:60}],notes:[{id:'n',scope,title:'수업 제목',subject:'자료',content:'RAW_NOTE_SECRET',summary:'노트 요약',cards:[],updatedAt:new Date().toISOString()}]};
   assert.equal((await request('/state','PUT',{revision:s.revision,state},cookie)).status,200);return cookie;
  };
  const a=await createUser('a@example.test','ACCOUNT_A_EVENT'),b=await createUser('b@example.test','ACCOUNT_B_EVENT');
  const status=await(await request('/ai/status','GET',undefined,a)).json();assert.equal(status.configured,true);assert.equal(JSON.stringify(status).includes('fake-server-key'),false);
  const chat=await request('/ai/chat','POST',{question:'1월 5일 두시 동아리 일정 등록',history:[]},a);assert.equal(chat.status,200);assert.equal((await chat.json()).event.date,'2027-01-05');
  let data=JSON.stringify(outgoing);assert.match(data,/ACCOUNT_A_EVENT/);for(const s of ['ACCOUNT_B_EVENT','CROSS_SCOPE_SECRET','RAW_NOTE_SECRET','a@example.test','fake-server-key'])assert.ok(!data.includes(s),s);
  const before=await(await request('/session','GET',undefined,a)).json();assert.equal(before.state.events.length,2);
  await request('/ai/chat','POST',{question:'수업 알려줘'},b);data=JSON.stringify(outgoing);assert.match(data,/ACCOUNT_B_EVENT/);assert.ok(!data.includes('ACCOUNT_A_EVENT'));
  assert.equal((await request('/ai/analyze','POST',{content:lecture},a)).status,200);
  assert.equal((await request('/ai/analyze','POST',{content:''},a)).status,400);
  assert.equal((await request('/state','PUT',{revision:before.revision,state:{...before.state,events:[...before.state.events,{...emptyEvent,id:'new',scope:before.state.events[0].scope,dueDate:undefined,date:'2027-02-30'}]}},a)).status,400);
 } finally {await new Promise(r=>app.close(r));api.close();await rm(dir,{recursive:true,force:true});}
});

const geminiCompleted=v=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(v)}]}}]});
test('Gemini is the default; a legacy OpenAI key never enables paid fallback',async()=>{
 const env={OPENAI_API_KEY:'old-key'};
 assert.deepEqual(createAiServiceFromEnv(env).status(),{configured:false,provider:'Gemini',model:null,requiresNonSensitiveConsent:true});
 assert.equal(createAiServiceFromEnv({...env,AI_PROVIDER:'openai'}).status().provider,'OpenAI');
 assert.equal(createAiServiceFromEnv({...env,GEMINI_API_KEY:'fake'}).status().model,'gemini-3.5-flash-lite');
 assert.equal(createAiServiceFromEnv({...env,GEMINI_API_KEY:'fake',UNIMATE_AI_DISABLED:'1'}).status().configured,false);
});
test('Gemini consent, JSON schema, grounded cards, and no private context or history',async()=>{
 const calls=[];
 const ai=createAiServiceFromEnv({GEMINI_API_KEY:'fake',OPENAI_API_KEY:'old-key'},{fetchImpl:async(url,options)=>{
  const body=JSON.parse(options.body),input=JSON.parse(body.contents[0].parts[0].text);
  calls.push({url,options,body,input});return geminiCompleted(input.lecture?generated:{answer:'일반 답변',event:null});
 }});
 await assert.rejects(ai.analyze('a',lecture),{status:400});
 await assert.rejects(ai.chat('a','질문',[],{}),{status:400});assert.equal(calls.length,0);
 const result=await ai.analyze('a',lecture,true);
 assert.equal(result.provider,'Gemini');assert.equal(result.cards.length,1);
 assert.equal(calls[0].url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
 assert.equal(calls[0].options.headers['x-goog-api-key'],'fake');assert.equal(calls[0].options.headers.Authorization,undefined);
 assert.equal(calls[0].body.generationConfig.responseMimeType,'application/json');
 assert.equal(calls[0].body.generationConfig.responseJsonSchema.type,'object');
 assert.deepEqual(calls[0].input,{lecture});
 const reply=await ai.chat('a','운영체제란?', [{role:'user',text:'PRIVATE_HISTORY'}],{today:'2027-01-05',timezone:'Asia/Seoul',events:['PRIVATE_EVENT'],notes:['PRIVATE_NOTE'],email:'PRIVATE_EMAIL'},true);
 assert.equal(reply.provider,'Gemini');assert.deepEqual(calls[1].input,{question:'운영체제란?',history:[],context:{today:'2027-01-05',timezone:'Asia/Seoul'}});
 assert.ok(!JSON.stringify(calls).includes('PRIVATE_'));
});
test('Gemini quota, auth, safety and incomplete outputs fail without paid retry',async()=>{
 for (const [response,status] of [[Response.json({error:{status:'RESOURCE_EXHAUSTED',message:'secret'}},{status:429}),429],[new Response('secret',{status:403}),503],[Response.json({promptFeedback:{blockReason:'SAFETY'}}),422],[Response.json({candidates:[{finishReason:'MAX_TOKENS'}]}),502]]){
  let count=0;const ai=createAiServiceFromEnv({GEMINI_API_KEY:'fake',OPENAI_API_KEY:'unused'},{fetchImpl:async url=>{assert.match(url,/generativelanguage.googleapis.com/);count++;return response;}});
  await assert.rejects(ai.analyze('a',lecture,true),e=>e.status===status&&!e.message.includes('secret'));assert.equal(count,1);
 }
});

test('Gemini complete fenced JSON is accepted, invalid event is not saved, partial JSON is rejected',async()=>{
 const make=fetchImpl=>createAiServiceFromEnv({GEMINI_API_KEY:'fake'},{fetchImpl});
 const fenced=make(async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'never include this'},{text:'```json\n'+JSON.stringify({answer:'상태 관리 설명',event:null})+'\n```'}]}}]}));
 const r=await fenced.chat('a','React 상태란?',[],{},true);assert.equal(r.answer,'상태 관리 설명');assert.equal(r.event,null);
 const malformed=make(async()=>geminiCompleted({answer:'일정 초안을 제안합니다.',event:{...emptyEvent,time:'25:00'}}));
 const m=await malformed.chat('a','동아리 일정 등록',[],{},true);assert.equal(m.event,null);assert.match(m.warning,/저장되지 않았어요/);
 const incomplete=make(async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{"answer":"미완성'}]}}]}));
 await assert.rejects(incomplete.chat('a','질문',[],{},true),{status:502,code:'AI_TRUNCATED'});
 const invalid=make(async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'not json'}]}}]}));
 await assert.rejects(invalid.chat('a','질문',[],{},true),{status:502,code:'AI_INVALID_JSON'});
 const upstream=make(async()=>new Response('private data',{status:503}));
 await assert.rejects(upstream.chat('a','질문',[],{},true),e=>e.code==='AI_UPSTREAM'&&!e.message.includes('private data'));
});
