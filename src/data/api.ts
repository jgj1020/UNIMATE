import type { Session, UserState, AiStatus, AiLecture, AiReply, Message } from '../types';

export class ApiError extends Error {
  status: number;
  code?:string;
  constructor(status: number, message: string, code?:string) { super(message); this.status=status;this.code=code; }
}

async function request<T>(path: string, method='GET', data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api'+path, { method, credentials:'same-origin', headers:data===undefined?undefined:{'Content-Type':'application/json'}, body:data===undefined?undefined:JSON.stringify(data) });
  } catch { throw new ApiError(503,'로컬 서버에 연결하지 못했어요. npm run dev로 실행했는지 확인해 주세요.'); }
  if(!String(res.headers.get('content-type')||'').includes('application/json'))throw new ApiError(503,'로컬 API 서버가 연결되지 않았어요.');
  const json=await res.json().catch(()=>null);
  if(!res.ok)throw new ApiError(res.status,json?.message||'서버 요청에 실패했어요.',json?.code);
  if(json===null&&path!=='/session')throw new ApiError(503,'로컬 API가 연결되지 않았어요.');
  return json as T;
}
export const api={
  session:()=>request<Session|null>('/session'),
  register:(name:string,email:string,password:string)=>request<{message:string}>('/register','POST',{name,email,password}),
  login:(email:string,password:string)=>request<Session>('/login','POST',{email,password}),
  logout:()=>request<{ok:boolean}>('/logout','POST',{}),
  aiStatus:()=>request<AiStatus>('/ai/status'),
  analyzeLecture:(content:string,allowNonSensitive=false)=>request<AiLecture>('/ai/analyze','POST',{content,...(allowNonSensitive?{allowNonSensitive:true}:{})}),
  assistant:(question:string,history:Message[],allowNonSensitive=false)=>request<AiReply>('/ai/chat','POST',{question,history:history.slice(-8).map(m=>({role:m.role,text:m.text.slice(0,1500)})),...(allowNonSensitive?{allowNonSensitive:true}:{})}),
  save:(state:UserState,revision:number)=>request<Session>('/state','PUT',{state,revision}),
};
