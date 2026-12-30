import { useEffect,useState } from 'react';
import { api } from './api';
import { generateCardsFromText } from './quiz';
import type { AiStatus, StudyCard } from '../types';

export function useAiStatus(){
 const [status,setStatus]=useState<AiStatus|null>(null);
 useEffect(()=>{let active=true;api.aiStatus().then(s=>{if(active)setStatus(s);}).catch(()=>{if(active)setStatus({configured:false,provider:'Gemini',model:null});});return()=>{active=false;};},[]);
 return status;
}
export type LectureResult={title:string;summary?:string;cards:StudyCard[];source:'ai'|'local';warning?:string};
export async function prepareLecture(content:string,useAI:boolean,allowNonSensitive=false):Promise<LectureResult>{
 const local=():LectureResult=>({
  title:content.split(/\r?\n/).map(line=>line.replace(/^\s*(?:#+|[-*]|\d+[.)])\s*/,'').trim()).find(Boolean)?.slice(0,70)||'빠른 복습',
  cards:generateCardsFromText(content),source:'local',
 });
 if(!useAI||!content.trim())return local();
 try{return await api.analyzeLecture(content,allowNonSensitive);}catch(e){
  return {...local(),warning:(e instanceof Error?e.message:'AI 분석에 실패했어요.')+' · 로컬 방식으로 생성했어요.'};
 }
}
