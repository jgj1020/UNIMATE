import { PageHeading } from '../components/Layout';
import CampusSettings from '../components/CampusSettings';
import type { Account,CampusProfile } from '../types';
export default function Profile({profile,account,onSave,logout}:{profile:CampusProfile;account:Account;onSave:(p:CampusProfile)=>Promise<boolean>;logout:()=>void}){
 return <section><PageHeading title="내 정보" subtitle="학교와 학과, AI 비서 이름을 설정해요."/><div className="panel account-panel"><strong>{account.name}</strong><small>{account.email}</small></div><CampusSettings initial={profile} onSave={onSave}/><button className="secondary full logout-mobile" onClick={logout}>로그아웃</button></section>;
}
