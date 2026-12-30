import { useEffect,useState } from 'react';
import { api,ApiError } from './api';
import { generateCardsFromText } from './quiz';
import type { AiStatus, StudyCard } from '../types';

export function useAiStatus(){
 const [status,setStatus]=useState<AiStatus|null>(null);
 useEffect(()=>{let active=true;api.aiStatus().then(s=>{if(active)setStatus(s);}).catch(()=>{if(active)setStatus({configured:false,provider:'Gemini',model:null});});return()=>{active=false;};},[]);
 return status;
}
export function aiErrorMessage(error:unknown,fallback='AI 요청에 실패했어요.'){
 const message=error instanceof Error?error.message:fallback;
 return error instanceof ApiError&&error.code?message+' ('+error.code+')':message;
}
export function makeLocalTitle(content:string):string{
 const line=content.split(/\r?\n/).map(s=>s.replace(/^\s*(?:#+|[-*]|\d+[.)])\s*/,'').trim()).find(Boolean);
 if(!line)return '빠른 복습';
 // Prefer an explicit heading or term; never cut mid-word without an ellipsis.
 const term=line.match(/^(.{1,32}?)(?:\s*[|:：]\s*|은\s|는\s|이란\s|란\s)/)?.[1]?.trim();
 if(term)return term+' 복습';
 const first=line.split(/[.!?。！？]\s|[。！？]/)[0].trim();
 if(first.length<=36)return first;
 const words=first.slice(0,35).replace(/\s+\S*$/,'').trim();
 return (words.length>=8?words:first.slice(0,35))+'…';
}
export type LectureResult={title:string;summary?:string;cards:StudyCard[];source:'ai'|'local';warning?:string};
export async function prepareLecture(content:string,useAI:boolean,allowNonSensitive=false):Promise<LectureResult>{
 const local=():LectureResult=>({
  title:makeLocalTitle(content),
  cards:generateCardsFromText(content),source:'local',
 });
 if(!useAI||!content.trim())return local();
 try{return await api.analyzeLecture(content,allowNonSensitive);}catch(e){
  return {...local(),warning:aiErrorMessage(e,'AI 분석에 실패했어요.')+' · 로컬 방식으로 생성했어요.'};
 }
}
