import type { ReactNode } from 'react';
import { CalendarDays, House, Sparkles, NotebookPen, Utensils, LogOut, UserRound, MapPin } from 'lucide-react';
import type { CampusProfile, Page } from '../types';

const links = [
  { id: 'home', label: '홈', Icon: House },
  { id: 'schedule', label: '일정', Icon: CalendarDays },
  { id: 'assistant', label: 'AI 비서', Icon: Sparkles },
  { id: 'notes', label: '강의 노트', Icon: NotebookPen },
  { id: 'meals', label: '한 끼', Icon: Utensils },
] as const;

export function BrandIcon() {
  return <img src="/unimate-logo.png" className="brand-icon" alt="" width={256} height={256} draggable={false}/>;
}

export function Brand() {
  return <div className="brand" aria-label="UNIMATE"><span className="brand-mark" aria-hidden><BrandIcon/></span><span>unimate.</span></div>;
}

export function Layout({ page, navigate, logout, profile, children }: { page: Page; navigate: (p: Page) => void; logout: () => void; profile: CampusProfile; children: ReactNode }) {
  const nav = (mobile = false) => links.map(({ id, label, Icon }) => (
    <button key={id} className={`nav-link ${page === id ? 'active' : ''} ${id === 'assistant' ? 'ai-link' : ''}`} aria-label={label} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
      <span className="nav-icon"><Icon size={21}/></span><span>{mobile && id === 'assistant' ? 'AI' : label}</span>
    </button>
  ));
  return <div className="app">
    <aside className="sidebar"><Brand/><nav aria-label="주 메뉴">{nav()}</nav><div className="sidebar-bottom">
      <button className={`nav-link ${page === 'profile' ? 'active' : ''}`} onClick={() => navigate('profile')}><UserRound size={20}/> 내 정보</button>
      <button className="nav-link" onClick={logout}><LogOut size={20}/> 로그아웃</button>
    </div></aside>
    <main className="main"><header className="topbar"><div className="mobile-brand"><Brand/></div>
      <button className="campus-context" onClick={() => navigate('profile')} aria-label="학교 및 학과 설정"><MapPin size={16}/><span><strong>{profile.schoolName}</strong><small>{profile.department} · {profile.grade === '5+' ? '기타' : profile.grade+'학년'}</small></span></button>
      <button className="avatar" aria-label="내 정보" onClick={() => navigate('profile')}>{Array.from(profile.nickname)[0] || '학'}</button>
    </header>{children}</main>
    <nav className="mobile-nav" aria-label="모바일 메뉴">{nav(true)}</nav>
  </div>;
}

export function PageHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</header>;
}
