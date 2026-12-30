import { readdir,readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { DatabaseSetupError,loadLocalEnv,makePool,safeError } from './connection.mjs';

const migrationsDir=new URL('../../db/migrations/',import.meta.url);
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function migrations(directory=migrationsDir){
  const names=(await readdir(directory)).filter(n=>/^\d{3}_[a-z0-9_]+\.sql$/.test(n)).sort();
  if(!names.length||new Set(names.map(n=>n.slice(0,3))).size!==names.length)throw new DatabaseSetupError('마이그레이션 파일 번호를 확인하세요.');
  return Promise.all(names.map(async name=>{
    const sql=(await readFile(new URL(name,directory),'utf8')).replace(/\r\n/g,'\n');
    return {name,sql,checksum:digest(sql)};
  }));
}
export async function migrate(pool,directory=migrationsDir){
  const files=await migrations(directory),client=await pool.connect();
  let discard=false;
  try{
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(184221,700)');
    const version=await client.query("SELECT current_setting('server_version_num')::int AS v");
    if(version.rows[0].v<170000)throw new DatabaseSetupError('PostgreSQL 17 이상이 필요합니다.');
    await client.query('CREATE SCHEMA IF NOT EXISTS unimate');
    const meta=await client.query("SELECT to_regclass('unimate.schema_migrations') IS NOT NULL AS exists");
    if(!meta.rows[0].exists){
      const existing=await client.query("SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname='unimate'");
      if(existing.rows[0].count)throw new DatabaseSetupError('기존 unimate 스키마에 이력 없는 객체가 있습니다. 덮어쓰지 않습니다.');
      await client.query(`CREATE TABLE unimate.schema_migrations(name text PRIMARY KEY,checksum char(64) NOT NULL CHECK(checksum ~ '^[0-9a-f]{64}$'),applied_at timestamptz NOT NULL DEFAULT now())`);
    }
    const stored=(await client.query('SELECT name,checksum FROM unimate.schema_migrations ORDER BY name')).rows;
    // Refuse edits, deleted files, renamed files, and inserting migrations before applied migrations.
    if(stored.length>files.length||stored.some((r,i)=>r.name!==files[i]?.name||r.checksum!==files[i]?.checksum))
      throw new DatabaseSetupError('이미 적용된 SQL의 이름 또는 체크섬이 달라졌습니다. 기존 마이그레이션을 변경하지 마세요.');
    const applied=[];
    for(const f of files.slice(stored.length)){
      await client.query(f.sql);
      await client.query('INSERT INTO unimate.schema_migrations(name,checksum) VALUES($1,$2)',[f.name,f.checksum]);
      applied.push(f.name);
    }
    await client.query('COMMIT');
    return {applied,unchanged:stored.map(r=>r.name),total:files.length};
  }catch(error){
    try{await client.query('ROLLBACK');}catch{discard=true;}
    throw error;
  }finally{client.release(discard);}
}
export async function provisionRoles(pool){
  const sql=await readFile(new URL('../../db/roles.sql',import.meta.url),'utf8');
  const client=await pool.connect();let discard=false;
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(184221,700)');await client.query(sql);await client.query('COMMIT');}
  catch(e){try{await client.query('ROLLBACK');}catch{discard=true;}throw e;}finally{client.release(discard);}
}
export async function databaseStatus(pool){
  const client=await pool.connect();
  try{
    const v=(await client.query("SELECT current_setting('server_version') AS version,to_regclass('unimate.schema_migrations') IS NOT NULL AS initialized")).rows[0];
    const applied=v.initialized?(await client.query('SELECT name,checksum FROM unimate.schema_migrations ORDER BY name')).rows:[];
    const files=await migrations();
    const consistent=applied.length<=files.length&&applied.every((r,i)=>r.name===files[i]?.name&&r.checksum===files[i]?.checksum);
    const tables=(await client.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='unimate' AND table_type='BASE TABLE'")).rows[0].n;
    return {version:v.version,applied:applied.map(r=>r.name),pending:consistent?files.slice(applied.length).map(f=>f.name):[],consistent,tables};
  }finally{client.release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  let pool;
  try{
    loadLocalEnv();pool=makePool();
    const action=process.argv[2]||'status';
    if(action==='migrate')console.log(JSON.stringify(await migrate(pool),null,2));
    else if(action==='roles'){await provisionRoles(pool);console.log('unimate_app / unimate_auth 역할 권한 구성 완료 (로그인 역할 별도 설정).');}
    else if(action==='status')console.log(JSON.stringify(await databaseStatus(pool),null,2));
    else throw new DatabaseSetupError('status | migrate | roles 중 하나를 선택하세요.');
  }catch(error){console.error(safeError(error));process.exitCode=1;}finally{await pool?.end();}
}
