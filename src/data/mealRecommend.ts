import type { Meal,MealTaste } from '../types';
export const tastes=[{id:'any',label:'아무거나'},{id:'hearty',label:'든든하게'},{id:'spicy',label:'매콤하게'},{id:'light',label:'간단하게'},{id:'noodles',label:'면 요리'},{id:'budget',label:'가성비'}] as const;
type Idea={name:string;tags:MealTaste[];description:string;symbol:string};
export type Recommendation={name:string;description:string;symbol:string;meal?:Meal;source:'saved'|'idea'};
const ideas:Idea[]=[
 {name:'제육덮밥',tags:['hearty','spicy','budget'],description:'매콤한 고기와 밥을 함께 즐기는 든든한 한 끼.',symbol:'🍚'},
 {name:'비빔밥',tags:['hearty','budget'],description:'여러 가지 나물과 밥을 섞어 먹는 한 그릇 메뉴.',symbol:'🥗'},
 {name:'잔치국수',tags:['noodles','light','budget'],description:'따뜻한 국물과 면이 생각날 때.',symbol:'🍜'},
 {name:'김밥',tags:['light','budget'],description:'바쁜 수업 사이에 비교적 간단히 먹을 수 있는 메뉴.',symbol:'🍙'},
 {name:'순두부찌개',tags:['hearty','spicy'],description:'따뜻한 찌개와 밥이 당기는 날에.',symbol:'🍲'},
 {name:'돈가스',tags:['hearty'],description:'바삭한 튀김과 밥 조합이 생각날 때.',symbol:'🍛'},
 {name:'우동',tags:['noodles','light'],description:'따뜻하고 부드러운 면 요리를 원할 때.',symbol:'🍜'},
 {name:'떡볶이와 튀김',tags:['spicy'],description:'매콤한 분식이 당기는 순간에.',symbol:'🌶️'},
 {name:'샌드위치',tags:['light'],description:'시간이 많지 않은 날 간단히 먹기 좋은 메뉴.',symbol:'🥪'},
 {name:'볶음밥',tags:['hearty','budget'],description:'간편하게 밥으로 한 끼를 해결하고 싶을 때.',symbol:'🍳'},
 {name:'칼국수',tags:['noodles','hearty'],description:'따뜻한 국물과 든든한 면이 생각날 때.',symbol:'🍜'},
 {name:'덮밥',tags:['hearty','budget','light'],description:'바쁜 일정 사이에 한 그릇으로 식사하기.',symbol:'🍛'}
];
export function tasteFromQuestion(q:string):MealTaste{
 return /매운|맵|매콤|떡볶이/.test(q)?'spicy':/면|국수|라면|우동/.test(q)?'noodles':/저렴|싸|가성비|예산/.test(q)?'budget':/가볍|간단|바쁘|빠르/.test(q)?'light':/든든|배고/.test(q)?'hearty':'any';
}
function compatible(m:Meal,taste:MealTaste){
 if(taste==='any'||taste==='budget')return true;
 if(taste==='noodles')return m.category==='noodles'||/면|국수|우동|파스타/.test(m.name);
 if(taste==='hearty')return m.category==='rice'||/덮밥|찌개|국밥|돈가스/.test(m.name);
 if(taste==='spicy')return /매운|매콤|제육|떡볶이|불닭|마라|짬뽕/.test(m.name+' '+m.detail);
 return /김밥|샌드위치|토스트|국수|샐러드|주먹밥/.test(m.name+' '+m.detail);
}
/** Recommends from user records first; otherwise returns a clearly labeled general food idea. */
export function recommendMeal(meals:Meal[],taste:MealTaste,remaining:number|null,favorites:string[],previous?:string):Recommendation{
 const matching=meals.filter(m=>(remaining===null||m.price<=remaining)&&compatible(m,taste));
 const sorted=[...matching].sort((a,b)=>taste==='budget'?a.price-b.price:Number(favorites.includes(b.id))-Number(favorites.includes(a.id))||a.price-b.price);
 const available=sorted.filter(m=>m.name!==previous);
 const saved=available.length?available[0]:!previous?sorted[0]:undefined;
 if(saved)return {name:saved.name,description:(favorites.includes(saved.id)?'찜한 메뉴 중에서 골랐어요. ':taste==='budget'?'등록한 메뉴의 가격을 비교했어요. ':'등록한 메뉴와 선택한 취향을 비교했어요. ')+saved.venue+' · '+saved.price.toLocaleString()+'원',symbol:saved.category==='noodles'?'🍜':'🍚',meal:saved,source:'saved'};
 const pool=ideas.filter(x=>taste==='any'||x.tags.includes(taste)).filter(x=>x.name!==previous);
 const idea=pool[Math.floor(Math.random()*pool.length)]||ideas[0];
 return {name:idea.name,description:idea.description,symbol:idea.symbol,source:'idea'};
}
