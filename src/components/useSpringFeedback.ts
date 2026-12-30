import { useEffect } from 'react';

/** Short press-and-rebound feedback for mouse, touch and keyboard activation. */
export function useSpringFeedback(){
 useEffect(()=>{
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const active=new WeakMap<Element,Animation>();
  function onClick(e:MouseEvent){
   if(motion.matches||!(e.target instanceof Element))return;
   const target=e.target.closest<HTMLElement>('button:not(:disabled),a[data-spring]');
   if(!target||typeof target.animate!=='function')return;
   active.get(target)?.cancel();
   const animation=target.animate([
    {scale:'.95',offset:0},
    {scale:'1.055',offset:.38},
    {scale:'.99',offset:.72},
    {scale:'1',offset:1}
   ],{duration:330,easing:'cubic-bezier(.2,.9,.25,1)',fill:'none'});
   active.set(target,animation);
  }
  document.addEventListener('click',onClick,true);
  return()=>document.removeEventListener('click',onClick,true);
 },[]);
}
