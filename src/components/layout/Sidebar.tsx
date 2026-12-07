import React, { useEffect, useState } from 'react';
import { BriefcaseBusiness, ChevronLeft, ChevronRight, MessageSquareText, UsersRound, X } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { adminMessageNavigation, adminPeopleNavigation, adminProjectNavigation, employeeNavigation, hrNavigation, managerNavigation } from '../../config/navigation';
import { chatApi } from '../../services/api/chat.api';

export const Sidebar: React.FC<{ collapsed: boolean; mobileOpen: boolean; onMobileClose: () => void; onToggle: () => void }> = ({ collapsed, mobileOpen, onMobileClose, onToggle }) => {
  const { adminArea, setAdminArea, activeTab, setActiveTab, currentUser } = useAuthStore();
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false);
  useEffect(() => { const check = () => chatApi.list().then((items) => setHasUnreadMessages(items.some((item) => item.unreadCount > 0))).catch(() => undefined); check(); const timer = window.setInterval(check, 20000); return () => window.clearInterval(timer); }, []);
  const items = currentUser.role === 'ADMIN'
    ? adminArea === 'PROJECTS' ? adminProjectNavigation : adminArea === 'PEOPLE' ? adminPeopleNavigation : adminMessageNavigation
    : currentUser.role === 'HR' ? hrNavigation : currentUser.role === 'MANAGER' ? managerNavigation : employeeNavigation;
  const compact = collapsed && !mobileOpen;
  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onMobileClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen, onMobileClose]);

  return <>
    {mobileOpen && <button type="button" aria-label="Đóng menu điều hướng" onClick={onMobileClose} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}
    <aside id="workspace-sidebar" className={`fixed inset-y-0 left-0 z-40 w-[min(272px,85vw)] flex-col border-r border-slate-200 bg-white text-slate-800 shadow-[4px_0_24px_rgba(15,23,42,.04)] transition-all lg:flex ${mobileOpen ? 'flex' : 'hidden'} ${collapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'}`}>
      <button type="button" onClick={onMobileClose} aria-label="Đóng menu" className="absolute right-2 top-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><X className="h-4 w-4" /></button>
    <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 font-black text-white shadow-lg shadow-blue-200">W</div>{!compact && <div className="min-w-0"><div className="truncate text-sm font-bold text-slate-900">WorkSphere</div><div className="text-[11px] text-slate-400">Enterprise Workspace</div></div>}</div>
    {currentUser.role === 'ADMIN' && <div className="p-3">{!compact && <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">Không gian quản trị</div>}<div className={`grid gap-1 rounded-xl bg-slate-100 p-1 ${collapsed ? 'grid-cols-1' : 'grid-cols-3'}`}>
      <button onClick={() => setAdminArea('PROJECTS')} title="Quản lý dự án" className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[11px] font-semibold transition ${adminArea === 'PROJECTS' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><BriefcaseBusiness className="h-4 w-4" />{!compact && 'Dự án'}</button>
      <button onClick={() => setAdminArea('PEOPLE')} title="Quản lý nhân sự" className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[11px] font-semibold transition ${adminArea === 'PEOPLE' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><UsersRound className="h-4 w-4" />{!compact && 'Nhân sự'}</button>
      <button onClick={() => setAdminArea('MESSAGES')} title="Tin nhắn" className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-[11px] font-semibold transition ${adminArea === 'MESSAGES' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><MessageSquareText className="h-4 w-4" />{!compact && 'Tin nhắn'}</button>
    </div></div>}
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Điều hướng chính">{items.map(item => { const Icon = item.icon; const selected = activeTab === item.id; return <button key={item.id} onClick={() => { setActiveTab(item.id); onMobileClose(); }} title={item.label} aria-current={selected ? 'page' : undefined} className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${selected ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}><span className="relative"><Icon className="h-[18px] w-[18px] shrink-0" />{item.id === 'messages' && hasUnreadMessages && <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />}</span>{!compact && <span className="min-w-0"><span className="block text-xs font-semibold">{item.label}</span></span>}</button>; })}</nav>

    <button onClick={onToggle} className="m-3 mt-0 hidden items-center lg:flex justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-900">{collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" /> Thu gọn</>}</button>
    </aside>
  </>;
};
