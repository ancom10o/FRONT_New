import { displayLabel } from '../common/displayLabel';
import React, { useEffect, useMemo, useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, Search } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { projectApi } from '../../services/api/project.api';
import { taskApi } from '../../services/api/task.api';
import { userApi } from '../../services/api/user.api';
import { employeeProfileApi } from '../../services/api/employee-profile.api';
import { EmployeeProfileModal } from '../../features/members/EmployeeProfileModal';
import { AppNotification, notificationApi } from '../../services/api/notification.api';

export const Header: React.FC<{ onLogout: () => void; onMenu: () => void; menuOpen: boolean }> = ({ onLogout, onMenu, menuOpen }) => {
  const { currentUser: user, setActiveTab, setAdminArea, setNotificationTarget } = useAuthStore();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [data, setData] = useState<{ projects: any[]; tasks: any[]; users: any[]; profiles: Record<string, string> }>({ projects: [], tasks: [], users: [], profiles: {} });
  useEffect(() => {
    let active = true;
    Promise.allSettled([projectApi.getProjects(), taskApi.getTasks(), userApi.getUsers()])
      .then(([projectResult, taskResult, userResult]) => {
        if (!active) return;
        setData({
          projects: projectResult.status === 'fulfilled' ? projectResult.value : [],
          tasks: taskResult.status === 'fulfilled' ? taskResult.value : [],
          users: userResult.status === 'fulfilled' ? userResult.value : [],
          profiles: {},
        });
      });
    return () => { active = false; };
  }, [user.id]);
  const searching = Boolean(search.trim());
  useEffect(() => {
    if (!searching || !data.users.length) return;
    let active = true;
    const pending = data.users.filter(item => !(String(item.id) in data.profiles));
    const readProfiles = async () => {
      for (let index = 0; active && index < pending.length; index += 4) {
        const entries = await Promise.all(pending.slice(index, index + 4).map(async item => {
          try {
            const { profile } = await employeeProfileApi.getByUserId(item.id);
            return [String(item.id), JSON.stringify({
              skills: profile?.skills, educations: profile?.educations,
              certifications: profile?.certifications, languages: profile?.languages,
            })] as const;
          } catch { return [String(item.id), ''] as const; }
        }));
        if (active) setData(current => ({ ...current, profiles: { ...current.profiles, ...Object.fromEntries(entries) } }));
      }
    };
    void readProfiles();
    return () => { active = false; };
  }, [searching, data.users]);

  useEffect(() => { notificationApi.getMine().then(setNotifications).catch(() => setNotifications([])); }, []);
  useEffect(() => { let active = true; employeeProfileApi.getByUserId(user.id).then((result) => { if (active) setAvatarUrl(result.profile?.avatarUrl || ''); }).catch(() => { if (active) setAvatarUrl(''); }); return () => { active = false; }; }, [user.id]);
  const results = useMemo(() => { const term = search.trim().toLowerCase(); if (!term) return []; return [{ label: 'Dự án', items: data.projects.filter((item) => `${item.name} ${item.description || ''}`.toLowerCase().includes(term)).slice(0, 5) }, { label: 'Công việc', items: data.tasks.filter((item) => `${item.title} ${item.description || ''} ${item.assigneeName || ''}`.toLowerCase().includes(term)).slice(0, 5) }, { label: 'Nhân sự', items: data.users.filter((item) => `${item.full_name || item.name} ${item.email} ${item.departmentName || ''} ${data.profiles[String(item.id)] || ''}`.toLowerCase().includes(term)).slice(0, 8) }].filter((group) => group.items.length); }, [search, data]);
  const canOpenProfile = true;
  const openNotification = (item: AppNotification) => {
    if (!item.read) {
      notificationApi.markRead(item.id)
        .then(() => setNotifications(current => current.map(value => value.id === item.id ? { ...value, read: true } : value)))
        .catch(() => undefined);
    }
    // Drop any previous deep-link target before resolving this notification.
    setNotificationTarget(null);
    const link = item.link || '';
    const normalizedType = (item.type || '').toUpperCase().replace(/-/g, '_');
    const taskId = link.match(/(?:task|tasks)\/(\d+)/i)?.[1] || link.match(/[?&]taskId=(\d+)/i)?.[1];
    const projectId = link.match(/(?:project|projects)\/(\d+)/i)?.[1] || link.match(/[?&]projectId=(\d+)/i)?.[1];
    const conversationId = link.match(/(?:conversation|conversations|chats)\/(\d+)/i)?.[1];
    const messageId = link.match(/(?:message|messages)\/(\d+)/i)?.[1];
    const profileRequestId = link.match(/(?:profile-change-requests|profile-requests)\/(\d+)/i)?.[1] || link.match(/[?&](?:requestId|profileRequestId)=(\d+)/i)?.[1];
    const isProfileApproval = /^(PROFILE_)?(CHANGE_)?(REQUEST_)?APPROVAL$/.test(normalizedType)
      || /PROFILE_(CHANGE_)?REQUEST_(SUBMITTED|PENDING|CREATED)/.test(normalizedType);
    const isProfileDecision = /^PROFILE_(APPROVED|REJECTED)$/.test(normalizedType);
    if (taskId) {
      setNotificationTarget({ taskId, taskProjectId: projectId });
      if (user.role === 'ADMIN') setAdminArea('PROJECTS');
      setActiveTab('tasks');
    } else if (projectId) {
      setNotificationTarget({ projectId });
      if (user.role === 'ADMIN') setAdminArea('PROJECTS');
      setActiveTab('projects');
    } else if (conversationId) {
      setNotificationTarget({ conversationId, messageId });
      if (user.role === 'ADMIN') setAdminArea('MESSAGES');
      setActiveTab('messages');
    } else if (isProfileApproval || (profileRequestId && (user.role === 'ADMIN' || user.role === 'HR') && !isProfileDecision)) {
      setNotificationTarget({ profileRequestId });
      if (user.role === 'ADMIN') setAdminArea('PEOPLE');
      setActiveTab('members');
    } else if (isProfileDecision) {
      // Decision notifications go to the employee whose profile changed, not to the reviewer queue.
      setProfileOpen(true);
    } else if (/profile/i.test(link) || /profile_approved|profile_rejected/i.test(item.type)) {
      if (user.role === 'ADMIN') setAdminArea('PEOPLE');
      if (user.role === 'ADMIN' || user.role === 'HR') {
        setActiveTab('members');
      } else {
        setProfileOpen(true);
      }
    } else if (/calendar/i.test(link)) {
      setActiveTab('calendar');
    } else if (/alerts/i.test(link)) {
      if (user.role === 'ADMIN') setAdminArea('PROJECTS');
      setActiveTab('alerts');
    } else {
      if (user.role === 'ADMIN') setAdminArea('PROJECTS');
      setActiveTab('alerts');
    }
    setNotificationsOpen(false);
  };
  return <><header className="sticky top-0 z-30 flex h-20 items-center gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7"><button onClick={onMenu} aria-label="Mở menu điều hướng" aria-expanded={menuOpen} aria-controls="workspace-sidebar" className="rounded-xl border border-slate-200 p-2.5 text-slate-600 lg:hidden"><Menu className="h-5 w-5" /></button><div className="relative hidden max-w-md flex-1 md:block"><label className="relative block"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50" placeholder="Tìm dự án, công việc, nhân sự..." /></label>{open && search.trim() && <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">{results.length ? results.map((group) => <div key={group.label} className="mb-2 last:mb-0"><p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">{group.label}</p>{group.items.map((item) => <button key={item.id} type="button" onClick={() => { setSearch(item.name || item.title || item.full_name || item.email); setOpen(false); }} className="block w-full rounded-xl px-2 py-2 text-left hover:bg-blue-50"><b className="block truncate text-xs text-slate-700">{item.name || item.title || item.full_name}</b><span className="block truncate text-[10px] text-slate-400">{item.departmentName || item.assigneeName || item.email || item.description || ''}</span></button>)}</div>) : <p className="px-3 py-5 text-center text-xs text-slate-400">Không tìm thấy kết quả</p>}</div>}</div><div className="ml-auto flex items-center gap-2"><button onClick={() => setNotificationsOpen(value => !value)} title="Thông báo" className="relative rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50"><Bell className="h-4 w-4" />{notifications.some((item) => !item.read) && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500" />}</button><div className="mx-1 h-8 w-px bg-slate-200" /><button type="button" onClick={() => canOpenProfile && setProfileOpen(true)} aria-label="Xem hồ sơ cá nhân" title={canOpenProfile ? 'Xem hồ sơ cá nhân' : undefined} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${canOpenProfile ? 'cursor-pointer hover:bg-blue-50' : 'cursor-default'}`}><div className="grid h-9 w-9 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white">{avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover"/> : user.name.split(' ').slice(-1)[0]?.slice(0, 1)}</div><div className="hidden text-left sm:block"><div className="max-w-40 truncate text-xs font-bold text-slate-800">{user.name}</div><div className="text-[10px] font-semibold text-slate-400">{displayLabel(user.role)}</div></div><ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" /></button><button onClick={onLogout} title="Đăng xuất" className="rounded-xl p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><LogOut className="h-4 w-4" /></button></div></header>{notificationsOpen && <div className="fixed right-4 top-[76px] z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-100 p-3"><b className="text-sm">Thông báo</b><button onClick={() => notificationApi.markAllRead().then(() => setNotifications(current => current.map(item => ({ ...item, read: true }))))} className="text-[11px] font-semibold text-blue-600">Đánh dấu đã đọc</button></div><div className="max-h-96 overflow-y-auto">{notifications.map(item => <button key={item.id} onClick={() => openNotification(item)} className={`block w-full border-b border-slate-50 p-3 text-left hover:bg-slate-50 ${item.read ? '' : 'bg-blue-50/50'}`}><div className={`text-xs text-slate-800 ${item.read ? 'font-medium' : 'font-bold'}`}>{item.title}</div><p className="mt-1 text-[11px] leading-4 text-slate-500">{item.message}</p><time className="mt-1 block text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString('vi-VN')}</time></button>)}{!notifications.length && <p className="p-8 text-center text-xs text-slate-400">Chưa có thông báo.</p>}</div></div>}{profileOpen && canOpenProfile && <EmployeeProfileModal user={user} onClose={() => setProfileOpen(false)} onAvatarChange={setAvatarUrl} />}</>;
};
