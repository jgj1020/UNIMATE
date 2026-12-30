import pg from 'pg';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Only CLI tools load the local .env. Database URLs are never returned to frontend or logs.
export function loadLocalEnv(){
  const file=resolve('.env');
  if(existsSync(file))process.loadEnvFile(file);
}
export function makePool(connectionString=process.env.UNIMATE_POSTGRES_URL){
  if(typeof connectionString!=='string'||!connectionString.trim())throw new DatabaseSetupError('UNIMATE_POSTGRES_URL 설정이 필요합니다.');
  return new pg.Pool({connectionString,max:4,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});
}
export const isUuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export async function setUserContext(client,userId){
  if(!isUuid(userId))throw new Error('유효한 인증 계정 ID가 필요합니다.');
  await client.query("SELECT set_config('unimate.user_id',$1,true)",[userId]);
}
// A verified server-side account id only. Never use a request-body/query userId.
// The supplied pool must run under a non-owner, non-BYPASSRLS application login.
export async function withUserTransaction(pool,userId,work){
  const client=await pool.connect();
  let discard=false;
  try{
    await client.query('BEGIN');
    await setUserContext(client,userId);
    const result=await work(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    try{await client.query('ROLLBACK');}catch{discard=true;}
    throw error;
  }finally{client.release(discard);}
}
export function safeError(error){
  // SQL detail/message may contain password hashes, raw lecture text, email or connection strings.
  if(error?.code&&/^[A-Z0-9_]{3,32}$/.test(String(error.code)))return 'DB 오류 코드: '+error.code;
  return error instanceof DatabaseSetupError?error.message:'DB 작업 실패. 연결 설정, 서버 실행 상태, 권한을 확인하세요.';
}
export class DatabaseSetupError extends Error{}
