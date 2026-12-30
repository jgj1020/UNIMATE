// SQLite's online backup API copies a consistent snapshot including WAL data. No destination overwrite.
import * as sqlite from 'node:sqlite';
import { existsSync,openSync,closeSync,unlinkSync,mkdirSync,statSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSetupError,safeError } from './connection.mjs';

export async function backupSqlite(source,destination){
  if(typeof sqlite.backup!=='function')throw new DatabaseSetupError('SQLite 백업은 Node.js 22.16 이상 또는 Node.js 24를 사용하세요.');
  const src=resolve(source),out=resolve(destination);
  if(src===out||!existsSync(src)||!statSync(src).isFile())throw new DatabaseSetupError('SQLite 원본 파일과 다른 백업 경로를 지정하세요.');
  if(existsSync(out))throw new DatabaseSetupError('백업 파일이 이미 있습니다. 다른 경로를 사용하세요.');
  mkdirSync(dirname(out),{recursive:true});
  // Exclusive creation prevents racing with another process; never overwrite an existing backup.
  let created=false,input,check;
  try{
    closeSync(openSync(out,'wx',0o600));created=true;
    input=new sqlite.DatabaseSync(src,{readOnly:true});
    await sqlite.backup(input,out);
    check=new sqlite.DatabaseSync(out,{readOnly:true});
    const integrity=check.prepare('PRAGMA quick_check').all();
    if(integrity.length!==1||Object.values(integrity[0])[0]!=='ok')throw new DatabaseSetupError('백업 파일 무결성 검사 실패.');
    return {verified:true};
  }catch(e){
    check?.close();check=undefined;input?.close();input=undefined;
    if(created)try{unlinkSync(out);}catch{/* A partial backup must not be used. */}
    if(e instanceof DatabaseSetupError)throw e;
    throw new DatabaseSetupError('SQLite 백업 실패. 원본 서버를 종료하고 다른 백업 경로로 시도하세요.');
  }finally{check?.close();input?.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const a=process.argv.slice(2);
    if(a.length!==4||a[0]!=='--source'||a[2]!=='--out'||!a[1]||!a[3])throw new DatabaseSetupError('사용법: npm run db:backup -- --source <SQLite 원본> --out <새 백업 경로>');
    await backupSqlite(a[1],a[3]);console.log('SQLite 백업 생성 및 무결성 검사 성공.');
  }catch(e){console.error(safeError(e));process.exitCode=1;}
}
