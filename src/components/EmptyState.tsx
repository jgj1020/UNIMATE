import type { LucideIcon } from 'lucide-react';
export function EmptyState({Icon,title,detail,action,label}:{Icon:LucideIcon;title:string;detail?:string;action?:()=>void;label?:string}){
 return <div className="empty-card"><div className="empty-icon"><Icon size={28}/></div><h3>{title}</h3>{detail&&<p>{detail}</p>}{action&&<button className="secondary" onClick={action}>{label||'추가하기'}</button>}</div>;
}
