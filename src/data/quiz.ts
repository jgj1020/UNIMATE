import type { StudyCard } from '../types';

export interface QuizQuestion { card:StudyCard; choices:string[] }
export interface QuizAnswer { card:StudyCard; given:string; correct:boolean; points:number }
export function normalizeAnswer(s:string){return s.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();}
export function compareAnswer(a:string,b:string){return normalizeAnswer(a)===normalizeAnswer(b);}
export function shuffle<T>(items:T[]):T[]{
 const result=[...items]; for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;
}
export function makeQuiz(cards:StudyCard[],limit=20):QuizQuestion[]{
 return shuffle(cards).slice(0,limit).map(card=>{
  const byNormalized=new Map<string,string>();
  for(const c of cards)if(!compareAnswer(c.answer,card.answer))byNormalized.set(normalizeAnswer(c.answer),c.answer);
  const alternatives=shuffle([...byNormalized.values()]).slice(0,3);
  return {card,choices:alternatives.length>=2?shuffle([card.answer,...alternatives]):[]};
 });
}
export function cardsFromText(content:string):StudyCard[]{
 const result:StudyCard[]=[];const seen=new Set<string>();
 for(const line of content.split(/\r?\n/)){
  const split=line.indexOf('|');if(split<0)continue;
  const question=line.slice(0,split).trim(),answer=line.slice(split+1).trim();const key=normalizeAnswer(question)+'\u0000'+normalizeAnswer(answer);
  if(question&&answer&&question.length<=500&&answer.length<=500&&!seen.has(key)){seen.add(key);result.push({id:crypto.randomUUID(),question,answer});}
 }
 return result.slice(0,200);
}

/**
 * Offline, extractive card generation. Uses only the supplied lecture text:
 * explicit Q | A pairs, glossary definitions and sentence cloze questions.
 * It is not an AI model and never supplies new factual answers.
 */
export function generateCardsFromText(content:string):StudyCard[]{
 const explicit=cardsFromText(content);
 if(explicit.length)return explicit;
 const result:StudyCard[]=[],seen=new Set<string>();
 const add=(question:string,answer:string)=>{
  question=question.trim();answer=answer.trim();
  const key=normalizeAnswer(question)+'\u0000'+normalizeAnswer(answer);
  if(question&&answer&&question.length<=500&&answer.length<=500&&!seen.has(key)&&result.length<40){
   seen.add(key);result.push({id:crypto.randomUUID(),question,answer});
  }
 };
 const clean=(s:string)=>s.replace(/^\s*(?:#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)/,'').replace(/\*\*|__|\x60/g,'').trim();
 const sentences=(s:string)=>s.split(/(?<=[.!?。])\s+/).map(x=>x.trim()).filter(Boolean);
 let heading='';
 for(const raw of content.split(/\r?\n/)){
  const line=clean(raw);
  if(!line||/^[-=_]+$/.test(line))continue;
  if(/^\s*#{1,6}\s+/.test(raw)||/^\s*\d+[.)]\s+/.test(raw)&&line.length<50&&!/[.!?。]$/.test(line)&&!line.includes(':')){
   heading=line;continue;
  }
  // Glossary style: short term followed by its definition.
  const definition=line.match(/^([^:：]{1,55})\s*[:：]\s*(.{8,})$/u);
  if(definition&&!/^(?:과목|제목|강의 제목|날짜|교수|학과|시간|예시|강의 내용)$/u.test(definition[1].trim())){
   add('다음 설명에 해당하는 용어는 무엇인가요?\n'+definition[2].trim(),definition[1]);continue;
  }
  if(/^(?:과목|제목|강의 제목|날짜|교수|학과|시간)\s*[:：]/u.test(line))continue;
  for(const sentence of sentences(line)){
   if(sentence.length<12||sentence.length>450||/[?？]$/.test(sentence))continue;
   // A Korean definition naturally introduces its subject with a particle.
   const subject=sentence.match(/^([\p{L}\p{N}][\p{L}\p{N}()·/ _-]{0,46}?)(?:이란|란|은|는)\s+(.+)$/u);
   if(subject&&subject[2].trim().length>=10){
    add('다음 설명에 해당하는 개념은 무엇인가요?\n'+subject[2],subject[1]);continue;
   }
   // A heading supplies context only. The blank and answer always come
   // from the exact sentence, so no ungrounded fact is introduced.
   const tokens=[...sentence.matchAll(/[\p{L}\p{N}][\p{L}\p{N}·_-]{2,}/gu)].filter(m=>m[0].length<=32&&!/^\d+$/.test(m[0]));
   const candidate=tokens.sort((a,b)=>b[0].length-a[0].length)[0];
   if(candidate&&candidate.index!==undefined){
    const offset=candidate.index,answer=candidate[0];
    const blank=sentence.slice(0,offset)+'_____ '+sentence.slice(offset+answer.length);
    add((heading?heading+' · ':'')+'빈칸에 들어갈 표현은?\n'+blank,answer);
   }
  }
 }
 // Very short but meaningful single lines still support a simple exact-text card.
 if(!result.length){
  for(const raw of content.split(/\r?\n/)){
   const line=clean(raw);
   if(line.length<2||line.length>450||!/[\p{L}\p{N}]/u.test(line)||/^[-=_]+$/.test(line))continue;
   const terms=[...line.matchAll(/[\p{L}\p{N}][\p{L}\p{N}·_-]+/gu)];
   const first=terms[0];if(!first||first.index===undefined)continue;
   const q=line.slice(0,first.index)+'_____'+line.slice(first.index+first[0].length);
   if(q.replace(/[_\s]/g,'').length>=2)add('강의 내용의 빈칸을 채워 보세요.\n'+q,first[0]);
  }
 }
 return result;
}
