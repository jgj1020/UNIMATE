import { test,expect } from '@playwright/test';

test('로컬 API: 인증 없는 접근 차단, 데이터 검증, 가입/로그인 분리, 세션 쿠키',async({request})=>{
  const mail=`api-${crypto.randomUUID()}@example.test`,password='Test-only-123!';
  const unauth=await request.put('/api/state',{data:{revision:0,state:{}}});expect(unauth.status()).toBe(401);
  expect((await request.get('/api/session')).status()).toBe(200);
  const reg=await request.post('/api/register',{data:{name:'API test',email:mail,password}});expect(reg.status()).toBe(201);
  expect(await (await request.get('/api/session')).json()).toBeNull();
  expect((await request.post('/api/register',{data:{name:'API test',email:mail,password}})).status()).toBe(409);
  const login=await request.post('/api/login',{data:{email:mail,password}});expect(login.status()).toBe(200);
  expect(login.headers()['set-cookie']).toContain('HttpOnly');expect(login.headers()['set-cookie']).toContain('SameSite=Strict');
  const current=await login.json();expect(current.state.events).toEqual([]);expect(current.state.meals).toEqual([]);expect(current.state.notes).toEqual([]);expect(current.state.profile).toBeNull();
  expect((await request.put('/api/state',{data:{revision:current.revision,state:{...current.state,weeklyBudget:-1}}})).status()).toBe(400);
  expect((await request.put('/api/state',{data:{revision:current.revision,state:{...current.state,weeklyBudget:30000}}})).status()).toBe(200);
  expect((await request.put('/api/state',{data:{revision:current.revision,state:current.state}})).status()).toBe(409);
  expect((await request.get('/server/api.mjs')).status()).toBe(403);
  expect((await request.get('/server/db/repository.mjs')).status()).toBe(403);
  expect((await request.get('/db/migrations/001_initial.sql')).status()).toBe(403);
  await request.post('/api/logout',{data:{}});expect(await (await request.get('/api/session')).json()).toBeNull();
});
