import type { CampusProfile, Meal } from '../types';

/** Search phrases are derived from the school and food details, never invented coordinates. */
function joinQuery(...parts:(string|undefined)[]){
 return [...new Set(parts.map(p=>p?.trim().replace(/\s+/g,' ')).filter((p):p is string=>Boolean(p)))].join(' ');
}
function schoolQuery(profile:CampusProfile){
 return profile.schoolId==='unassigned'||profile.schoolName==='학교 미설정' ? profile.campusArea.trim() : profile.schoolName.trim()||profile.campusArea.trim();
}
export function cafeteriaQuery(profile:CampusProfile){return joinQuery(schoolQuery(profile),'학생식당');}
export function nearbyFoodQuery(profile:CampusProfile){return joinQuery(schoolQuery(profile),'음식점');}
export function menuIdeaQuery(profile:CampusProfile,name:string){return joinQuery(schoolQuery(profile),name,'음식점');}
export function registeredMealQuery(profile:CampusProfile,meal:Meal){
 // For a named off-campus restaurant with an address, the address is a better search anchor.
 if(meal.locationType==='nearby'&&meal.address.trim())return joinQuery(meal.venue,meal.address);
 return joinQuery(schoolQuery(profile),meal.venue,meal.address)||joinQuery(meal.name,'음식점');
}
export function naverWebSearch(query:string){
 return 'https://map.naver.com/p/search/'+encodeURIComponent(query.trim()||'음식점');
}
/** NAVER cloud maps URL scheme: query and appname (the web page URL) are required. */
export function naverAppSearch(query:string,appname:string){
 return 'nmap://search?query='+encodeURIComponent(query.trim()||'음식점')+'&appname='+encodeURIComponent(appname);
}
