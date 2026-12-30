import { MapPin,ArrowUpRight,Smartphone,School,Utensils } from 'lucide-react';
import { cafeteriaQuery,nearbyFoodQuery,naverWebSearch,naverAppSearch } from '../data/naverMap';
import type { CampusProfile } from '../types';

/** External link uses a search, not an asserted place or distance. */
export function NaverMapLink({query,label='네이버 지도',ariaLabel,className='',app=false}:{query:string;label?:string;ariaLabel?:string;className?:string;app?:boolean}){
 const base=typeof window==='undefined'?'https://localhost/':window.location.origin+window.location.pathname;
 return <a className={`naver-map-link ${app?'naver-app-link':''} ${className}`} data-spring href={app?naverAppSearch(query,base):naverWebSearch(query)} target={app?undefined:'_blank'} rel={app?undefined:'noopener noreferrer'} aria-label={ariaLabel||label}>{app?<Smartphone size={16}/>:<MapPin size={17}/>}<span>{label}</span>{!app&&<ArrowUpRight size={16}/>}</a>;
}

export function CampusMapShortcuts({profile}:{profile:CampusProfile}){
 const cafeteria=cafeteriaQuery(profile),nearby=nearbyFoodQuery(profile);
 return <div className="campus-map-strip">
   <div className="map-strip-title"><span className="map-pin-mark"><MapPin size={20}/></span><div><h2>학교 근처 찾아가기</h2><p>{profile.schoolId==='unassigned'?'학교를 설정하면 학교 이름으로 검색돼요.':`${profile.schoolName} · 네이버 지도 검색`}</p></div></div>
   <div className="map-shortcuts">
    <a className="map-shortcut" data-spring href={naverWebSearch(cafeteria)} target="_blank" rel="noopener noreferrer"><span className="map-shortcut-icon"><School size={21}/></span><span><strong>학식 위치</strong><small>학생식당 검색</small></span><ArrowUpRight size={16}/></a>
    <a className="map-shortcut" data-spring href={naverWebSearch(nearby)} target="_blank" rel="noopener noreferrer"><span className="map-shortcut-icon"><Utensils size={21}/></span><span><strong>주변 식당</strong><small>학교 인근 음식점</small></span><ArrowUpRight size={16}/></a>
   </div>
   <div className="map-mobile-app"><NaverMapLink app query={cafeteria} label="네이버 지도 앱에서 학식 검색"/><span>앱 설치 시 이용할 수 있어요.</span></div>
 </div>;
}
