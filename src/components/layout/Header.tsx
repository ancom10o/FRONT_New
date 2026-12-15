import { AvatarSaved, UserAvatar } from '../common/UserAvatar';
import { displayLabel } from '../common/displayLabel';
import React, { useState } from 'react';
import { ChevronDown, LogOut, Menu } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { EmployeeProfileModal } from '../../features/members/EmployeeProfileModal';
import { NotificationBell } from './NotificationBell';
import { AppNotification } from '../../services/api/notification.api';

export const Header: React.FC<{ onLogout: () => void; onMenu: () => void; menuOpen: boolean }> = ({ onLogout, onMenu, menuOpen }) => {
  const { currentUser: user, departmentAccess, setActiveTab, setAdminArea, setNotificationTarget } = useAuthStore();
  const [profileOpen, setProfileOpen] = useState(false);
  const setAvatarUrl = React.useContext(AvatarSaved);
  const canOpenProfile = true;
  const openNotification = (item: AppNotification) => {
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
      setActiveTab(user.role === 'EMPLOYEE' ? 'employee-projects' : 'projects');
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

  };
  return <><header className="sticky top-0 z-30 flex h-20 items-center gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7"><button onClick={onMenu} aria-label="Mở menu điều hướng" aria-expanded={menuOpen} aria-controls="workspace-sidebar" className="rounded-xl border border-slate-200 p-2.5 text-slate-600 lg:hidden"><Menu className="h-5 w-5" /></button><div className="ml-auto flex items-center gap-2"><NotificationBell key={user.id} onOpen={openNotification} /><div className="mx-1 h-8 w-px bg-slate-200" /><button type="button" onClick={() => canOpenProfile && setProfileOpen(true)} aria-label="Xem hồ sơ cá nhân" title={canOpenProfile ? 'Xem hồ sơ cá nhân' : undefined} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${canOpenProfile ? 'cursor-pointer hover:bg-blue-50' : 'cursor-default'}`}><UserAvatar id={user.id} name={user.name} className="h-9 w-9 bg-gradient-to-br from-blue-500 to-indigo-600 text-xs text-white"/><div className="hidden text-left sm:block"><div className="max-w-40 truncate text-xs font-bold text-slate-800">{user.name}</div><div className="text-[10px] font-semibold text-slate-400">{user.role === 'HR' ? (departmentAccess?.hrHead ? 'Trưởng phòng nhân sự' : 'Nhân viên nhân sự') : displayLabel(user.role)}</div></div><ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" /></button><button onClick={onLogout} title="Đăng xuất" className="rounded-xl p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><LogOut className="h-4 w-4" /></button></div></header>{profileOpen && canOpenProfile && <EmployeeProfileModal user={user} onClose={() => setProfileOpen(false)} onAvatarChange={setAvatarUrl} />}</>;
};
