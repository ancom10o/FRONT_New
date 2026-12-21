import { departmentApi } from './services/api/department.api';
import { PerformanceView } from './features/dashboard/PerformanceView';
import { AvatarProvider } from './components/common/UserAvatar';
import { RenderErrorBoundary } from './components/common/RenderErrorBoundary';
import React, { useEffect, useState } from 'react';
import { LoginView } from './features/auth/LoginView';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { useAuthStore } from './store/auth.store';
import { PMOverview } from './features/dashboard/PMOverview';
import { EmployeeOverview } from './features/dashboard/EmployeeOverview';
import { TaskList } from './features/tasks/TaskList';
import { ProjectList } from './features/projects/ProjectList';
import { MembersWorkload } from './features/members/MembersWorkload';
import { AlertsView } from './features/alerts/AlertsView';
import { CalendarView } from './features/calendar/CalendarView';
import { ProjectTimelineView } from './features/timeline/ProjectTimelineView';
import { PermissionManagement } from './features/permissions/PermissionManagement';
import { HROverview } from './features/hr/HROverview';
import { DepartmentManagement } from './features/departments/DepartmentManagement';
import { ComingSoonMessages } from './features/messages/ComingSoonMessages';
import { authApi } from './services/api/auth.api';
import { Role, User } from './types';

const Screen: React.FC = () => {
  const { activeTab, currentUser } = useAuthStore();
  if (currentUser.role === 'EMPLOYEE' && !['employee-projects', 'tasks', 'calendar', 'messages'].includes(activeTab)) {
    return <EmployeeOverview />;
  }
  if (activeTab === 'people-report' && currentUser.role !== 'EMPLOYEE') return <PerformanceView key="people" area="PEOPLE" />;
  if (activeTab === 'project-report' && ['ADMIN','MANAGER'].includes(currentUser.role)) return <PerformanceView key="projects" area="PROJECTS" />;
  if (activeTab === 'messages') return <ComingSoonMessages />;
  if (currentUser.role === 'HR' && !['members', 'departments', 'permissions', 'people-overview'].includes(activeTab)) {
    return <MembersWorkload />;
  }
  if (activeTab === 'employee-overview') return <EmployeeOverview />;
  if (activeTab === 'project-overview' && currentUser.role === 'ADMIN') return <PMOverview />;
  if (activeTab === 'people-overview') return <HROverview />;
  if (activeTab === 'projects' || activeTab === 'employee-projects') {
    return <ProjectList key={currentUser.id} />;
  }
  if (activeTab === 'tasks') return <TaskList />;
  if (activeTab === 'members') return <MembersWorkload />;
  if (activeTab === 'manager-team') return <MembersWorkload />;
  if (activeTab === 'departments') return <DepartmentManagement />;
  if (activeTab === 'permissions') return <PermissionManagement />;
  if (activeTab === 'alerts') return <AlertsView />;
  if (activeTab === 'timeline' || activeTab === 'gantt') return <ProjectTimelineView managerId={currentUser.role === 'MANAGER' ? String(currentUser.id) : undefined} />;
  if (activeTab === 'calendar') return <CalendarView managerId={currentUser.role === 'MANAGER' ? String(currentUser.id) : undefined} assigneeId={currentUser.role === 'EMPLOYEE' ? String(currentUser.id) : undefined} />;
  return currentUser.role === 'ADMIN' ? <PMOverview /> : <EmployeeOverview />;
};

export const App: React.FC = () => {
  const userId = useAuthStore(s => s.currentUser.id);
  const setCurrentUser = useAuthStore(s => s.setCurrentUser);
  const activeTab = useAuthStore(s => s.activeTab);
  const [loggedIn, setLoggedIn] = useState(() => Boolean(sessionStorage.getItem('accessToken')));
  const [restoring, setRestoring] = useState(() => Boolean(sessionStorage.getItem('accessToken')));
  const [restoreError, setRestoreError] = useState('');
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const role = useAuthStore(s => s.currentUser.role);
  useEffect(() => {
    if (!loggedIn || !userId) return;
    let active = true;
    let checking = false;
    const refresh = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const current = await authApi.getCurrentUser();
        const user = useAuthStore.getState().currentUser;
        if (!active || String(current.userId) !== String(user.id)) return;
        const dept = current.departmentId ?? 0;
        if (user.role !== current.systemRole || String(user.departmentId ?? user.department_id ?? 0) !== String(dept)) {
          setCurrentUser({ ...user, role: current.systemRole as Role, system_role: current.systemRole as Role,
            departmentId: dept, department_id: dept, departmentName: undefined, department_name: undefined });
          if (user.role !== current.systemRole) return;
        }
        if (!['ADMIN', 'HR'].includes(current.systemRole)) return;
        const departmentAccess = await departmentApi.getAccess();
        if (active) useAuthStore.setState({ departmentAccess });
      } catch {
        if (active) useAuthStore.setState({ departmentAccess: undefined });
      } finally {
        checking = false;
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 10000);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [loggedIn, userId, role, setCurrentUser]);
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    const expire = () => { setLoggedIn(false); setSessionExpired(true); };
    window.addEventListener('session-expired', expire);
    return () => window.removeEventListener('session-expired', expire);
  }, []);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => { setMobileMenuOpen(false); }, [activeTab, loggedIn]);
  useEffect(() => {
    if (!sessionStorage.getItem('accessToken')) { setRestoring(false); return; }
    let active = true;
    setRestoring(true);
    setRestoreError('');
    authApi.getCurrentUser().then(current => {
      if (!active) return;
      const user: User = { id: current.userId, full_name: current.fullName, name: current.fullName, email: current.email, department_id: current.departmentId ?? 0, departmentId: current.departmentId ?? 0, system_role: current.systemRole as Role, role: current.systemRole as Role, status: 'ACTIVE' };
      setCurrentUser(user); setLoggedIn(true);
    }).catch(() => {
      if (!active) return;
      if (sessionStorage.getItem('accessToken')) setRestoreError('Chưa thể tải tài khoản. Kiểm tra kết nối rồi thử lại.');
      else setLoggedIn(false);
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [setCurrentUser, restoreAttempt]);
  if (restoring) return <div className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Đang khôi phục phiên đăng nhập...</div>;
  if (restoreError) return <main className="grid min-h-dvh place-items-center bg-slate-50 p-4">
    <div role="alert" className="space-y-3 text-sm">{restoreError}
      <div className="flex gap-4"><button onClick={() => setRestoreAttempt(value => value + 1)} className="font-semibold text-blue-700">Thử lại</button>
        <button onClick={() => { sessionStorage.removeItem('accessToken'); setRestoreError(''); setLoggedIn(false); }}>Đăng nhập lại</button></div>
    </div></main>;
  if (!loggedIn) return <LoginView notice={sessionExpired ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." : undefined} onLoggedIn={() => { setSessionExpired(false); setLoggedIn(true); }} />;
  const logout = () => { sessionStorage.removeItem('accessToken'); setLoggedIn(false); };
  const isPortfolioGantt = activeTab === 'timeline' || activeTab === 'gantt';
  const isViewportList = isPortfolioGantt || ['members', 'manager-team', 'departments', 'permissions', 'projects', 'employee-projects', 'tasks', 'alerts'].includes(activeTab);
  const isViewportContent = isViewportList || activeTab === 'messages';
  return (
    <AvatarProvider key={userId} userId={userId}>
    <div className="h-dvh min-h-0 overflow-hidden bg-[#f4f7fb] text-slate-800">
      <Sidebar collapsed={collapsed} mobileOpen={mobileMenuOpen} onMobileClose={() => setMobileMenuOpen(false)} onToggle={() => setCollapsed(value => !value)} />
      <div className={`flex h-full min-h-0 flex-col transition-all ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[272px]'}`}>
        <div className="shrink-0"><Header onLogout={logout} menuOpen={mobileMenuOpen} onMenu={() => setMobileMenuOpen(value => !value)} /></div>
        <main id="main-content" className={`mx-auto flex min-h-0 w-full flex-1 flex-col overflow-hidden px-4 py-3 sm:px-7 ${activeTab === 'messages' || isPortfolioGantt ? 'max-w-none' : 'max-w-[1680px]'}`}>
          <div data-screen={activeTab} className={`min-h-0 flex-1 ${isViewportContent ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'}`}>
            <RenderErrorBoundary key={role + activeTab}><Screen /></RenderErrorBoundary>
          </div>
        </main>
      </div>
    </div>
    </AvatarProvider>
  );
};
export default App;
