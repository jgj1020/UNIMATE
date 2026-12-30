import { useMemo,useState,type FormEvent,type CSSProperties } from 'react';
import { ArrowLeft,ArrowRight,Check,CheckCircle2,Flame,RotateCcw,Sparkles,Trophy,X,Zap } from 'lucide-react';
import { compareAnswer,makeQuiz,type QuizAnswer,type QuizQuestion } from '../data/quiz';
import type { QuizAttempt,StudyCard } from '../types';

const confetti=Array.from({length:28},(_,i)=>({i,x:(i*47)%100,color:['#ffab62','#ffe59c','#d6b1ff','#6af0c4','#ff785e'][i%5],delay:(i%7)*.065}));
export default function QuizGame({cards,scope,onExit,onFinish}:{cards:StudyCard[];scope:string;onExit:()=>void;onFinish:(attempt:QuizAttempt)=>Promise<boolean>}){
 const [questions,setQuestions]=useState<QuizQuestion[]>(()=>makeQuiz(cards));
 const [index,setIndex]=useState(0),[answers,setAnswers]=useState<QuizAnswer[]>([]),[input,setInput]=useState(''),[streak,setStreak]=useState(0),[best,setBest]=useState(0),[finished,setFinished]=useState(false),[saving,setSaving]=useState(false);
 const points=answers.reduce((sum,a)=>sum+a.points,0),correctCount=answers.filter(a=>a.correct).length;
 const current=questions[index],currentAnswer=answers[index],wrongCards=useMemo(()=>answers.filter(a=>!a.correct).map(a=>a.card),[answers]);
 function answer(given:string){if(!current||currentAnswer||!given.trim())return;const correct=compareAnswer(given,current.card.answer);const nextStreak=correct?streak+1:0;const earned=correct?100+Math.min(5,Math.max(0,nextStreak-1))*25:0;setAnswers(a=>[...a,{card:current.card,given:given.trim(),correct,points:earned}]);setStreak(nextStreak);setBest(b=>Math.max(b,nextStreak));}
 async function next(){if(!currentAnswer||saving)return;if(index+1<questions.length){setIndex(i=>i+1);setInput('');return;}
  setSaving(true);const ok=await onFinish({id:crypto.randomUUID(),scope,finishedAt:new Date().toISOString(),total:questions.length,correct:correctCount,points,bestStreak:best});setSaving(false);if(ok)setFinished(true);
 }
 function retry(onlyWrong:boolean){setQuestions(makeQuiz(onlyWrong?wrongCards:cards));setIndex(0);setAnswers([]);setStreak(0);setBest(0);setInput('');setFinished(false);}
 function exit(){if(!finished&&answers.length&&!window.confirm('진행 중인 퀴즈를 종료할까요? 이번 결과는 저장되지 않아요.'))return;onExit();}
 if(!questions.length)return <div className="panel"><p>복습 카드가 없어요.</p><button className="secondary" onClick={onExit}>노트로 돌아가기</button></div>;
 if(finished)return <div className="quiz-result route-enter">
  <div className="quiz-confetti" aria-hidden>{confetti.map(c=><i key={c.i} style={{'--x':c.x+'%','--delay':c.delay+'s','--color':c.color,'--rotation':(c.i*91)+'deg'} as CSSProperties}/>)}</div>
  <div className="trophy-orbit"><Trophy size={46}/></div><h1>복습 완료!</h1><p>등록한 카드 {questions.length}개를 복습했어요.</p>
  <div className="score-ring" style={{'--score':Math.round(correctCount/questions.length*100)+'%'} as CSSProperties}><div><strong>{Math.round(correctCount/questions.length*100)}%</strong><small>정답률</small></div></div>
  <div className="result-stats"><div><Zap size={20}/><strong>+{points.toLocaleString()}</strong><small>획득 XP</small></div><div><CheckCircle2 size={20}/><strong>{correctCount}/{questions.length}</strong><small>정답</small></div><div><Flame size={20}/><strong>{best}</strong><small>최고 콤보</small></div></div>
  {wrongCards.length>0&&<div className="review-box"><h2>다시 볼 카드 {wrongCards.length}개</h2>{answers.filter(a=>!a.correct).map(a=><div key={a.card.id}><strong>{a.card.question}</strong><small>내 답: {a.given}</small><span>정답: {a.card.answer}</span></div>)}</div>}
  <div className="quiz-result-actions">{wrongCards.length>0&&<button className="secondary" onClick={()=>retry(true)}><RotateCcw size={18}/> 오답 복습</button>}<button className="secondary" onClick={()=>retry(false)}><RotateCcw size={18}/> 다시 풀기</button><button className="primary" onClick={onExit}>노트로 돌아가기</button></div>
 </div>;
 return <div className="quiz-shell"><div className="quiz-top"><button className="text-button quiz-back" onClick={exit}><ArrowLeft size={18}/> 종료</button><span className="quiz-count">{index+1} / {questions.length}</span><span className={`combo ${streak>1?'hot':''}`}><Flame size={19}/>{streak} 콤보</span></div>
 <div className="quiz-progress" role="progressbar" aria-label="퀴즈 진행률" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answers.length}><i style={{width:(answers.length/questions.length*100)+'%'}}/></div>
 <div className="quiz-header"><div className="quiz-xp"><Zap size={18}/><strong key={points} className="pop-value">{points.toLocaleString()} XP</strong></div><span>{current.choices.length?'객관식':'주관식'}</span></div>
 <div className="quiz-question route-enter" key={current.card.id}><span className="quiz-question-icon"><Sparkles size={27}/></span><h1>{current.card.question}</h1><p>{current.choices.length?'가장 알맞은 정답을 선택하세요.':'등록한 카드의 정답을 직접 입력하세요.'}</p></div>
 {current.choices.length?<div className="quiz-options">{current.choices.map((choice,i)=>{
  const isCorrect=!!currentAnswer&&compareAnswer(choice,current.card.answer),isWrong=!!currentAnswer&&!currentAnswer.correct&&compareAnswer(choice,currentAnswer.given);
  return <button key={choice} className={`quiz-option ${isCorrect?'correct':''} ${isWrong?'wrong':''}`} onClick={()=>answer(choice)} disabled={!!currentAnswer}><span className="choice-letter">{String.fromCharCode(65+i)}</span><strong>{choice}</strong>{isCorrect?<Check size={21}/>:isWrong?<X size={21}/>:null}</button>;
 })}</div>:<form className="quiz-short" onSubmit={(e:FormEvent)=>{e.preventDefault();answer(input);}}><input aria-label="정답 입력" value={input} onChange={e=>setInput(e.target.value)} disabled={!!currentAnswer} placeholder="정답을 입력해 주세요" maxLength={500}/><button className="primary" disabled={!input.trim()||!!currentAnswer}>확인</button></form>}
 {currentAnswer&&<div className={`quiz-feedback ${currentAnswer.correct?'correct':'wrong'}`} role="status"><div>{currentAnswer.correct?<CheckCircle2 size={24}/>:<RotateCcw size={24}/>}<span><strong>{currentAnswer.correct?streak>1?`${streak}연속 정답! +${currentAnswer.points} XP`:`정답! +${currentAnswer.points} XP`:'괜찮아요, 다시 기억해요!'}</strong>{!currentAnswer.correct&&<small>정답: {current.card.answer}</small>}{current.card.evidence&&<small className="ai-evidence">원문 근거: {current.card.evidence}</small>}</span></div><button className="primary" onClick={()=>void next()} disabled={saving}>{saving?'저장 중...':index===questions.length-1?'결과 확인':'다음 문제'}<ArrowRight size={18}/></button></div>}
 </div>;
}
