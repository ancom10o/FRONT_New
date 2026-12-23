import { UserAvatar } from '../../components/common/UserAvatar';
import { confirmAction } from '../../components/common/ConfirmDialog';
import { displayLabel } from '../../components/common/displayLabel';
import { useDialog } from '../../hooks/useDialog';
import { canManageProject } from './projectPermissions';
import React, { useEffect, useMemo, useState } from 'react';
import { Search, Trash2, X } from 'lucide-react';
import { Department, Project, User } from '../../types';
import { departmentApi } from '../../services/api/department.api';
import { userApi } from '../../services/api/user.api';
import { ProjectMember, projectMemberApi } from '../../services/api/project-member.api';
import { useAuthStore } from '../../store/auth.store';
import { employeeProfileApi } from '../../services/api/employee-profile.api';

interface Props {
  project: Project | null;
  onClose: () => void;
}

const normalizeSearch = (value: string) => value.toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const profileMatch = (profileText: string, query: string) => {
  try {
    const parsed = JSON.parse(profileText) as unknown;
    const term = normalizeSearch(query);
    const visit = (value: unknown): string => {
      if (Array.isArray(value)) { for (const item of value) { const result = visit(item); if (result) return result; } return ''; }
      if (value && typeof value === 'object') {
        const object = value as Record<string, unknown>;
        const values = Object.values(object).filter((item) => item !== null && typeof item !== 'object').map(String);
        if (term && normalizeSearch(values.join(' ')).includes(term)) return values.join(' · ');
        for (const item of Object.values(object)) { const result = visit(item); if (result) return result; }
      }
      if (typeof value === 'string' && term && normalizeSearch(value).includes(term)) return value;
      return '';
    };
    return visit(parsed);
  } catch { return ''; }
};

export const ProjectMembersModal: React.FC<Props> = ({ project, onClose }) => {
  const currentUser = useAuthStore((state) => state.currentUser);
  const canManage = canManageProject(currentUser, project);
  const myDepartmentId = currentUser.departmentId ?? currentUser.department_id;
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const dialogRef = useDialog(!!project, onClose);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [projectRole, setProjectRole] = useState('MEMBER');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [profileSearchText, setProfileSearchText] = useState<Record<string, string>>({});

  const load = async () => {
    if (!project) return;
    const [memberData, userData, departmentData] = await Promise.all([
      projectMemberApi.getMembers(project.id),
      canManage ? userApi.getProjectMemberOptions(project.id) : [],
      canManage ? departmentApi.getDepartments() : [],
    ]);
    setMembers(memberData);
    setUsers(userData);
    setDepartments(departmentData);
  };

  useEffect(() => {
    if (!project) return;
    setLoading(true);
    load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Không thể tải thành viên dự án'))
      .finally(() => setLoading(false));
  }, [project?.id, canManage]);

  const searching = Boolean(search.trim());
  const profileCache = React.useRef(new Map<string, string>());
  useEffect(() => {
    if (!searching || !users.length) return;
    let active = true;
    // Cross-department selection grants directory access only, not access to private profiles.
    const pending = users.filter(user =>
      (currentUser.role === 'ADMIN' || (Number(myDepartmentId) > 0 && String(user.departmentId) === String(myDepartmentId)))
      && (departmentFilter === 'ALL' || String(user.departmentId) === departmentFilter)
      && !profileCache.current.has(String(user.id)));
    const readProfiles = async () => {
      for (let i = 0; active && i < pending.length; i += 4) {
        await Promise.all(pending.slice(i, i + 4).map(async user => {
          try {
            const { profile } = await employeeProfileApi.getByUserId(user.id);
            if (active) profileCache.current.set(String(user.id), JSON.stringify({
              skills: profile?.skills, educations: profile?.educations, certifications: profile?.certifications,
              languages: profile?.languages, notes: profile?.notes,
            }));
          } catch { /* Name and email searches remain available. */ }
        }));
        if (active) setProfileSearchText(Object.fromEntries(profileCache.current));
      }
    };
    void readProfiles();
    return () => { active = false; };
  }, [users, searching, departmentFilter, currentUser.role, myDepartmentId]);

  const availableUsers = useMemo(() => {
    const memberIds = new Set([...members.map((member) => String(member.userId)), ...selectedUsers.map((user) => String(user.id))]);
    const term = normalizeSearch(search);
    return users.flatMap(user => {
      if (user.status !== 'ACTIVE' || memberIds.has(String(user.id))) return [];
      if (departmentFilter !== 'ALL' && (user.role === 'ADMIN' || String(user.departmentId ?? user.department_id) !== departmentFilter)) return [];
      const match = term ? profileMatch(profileSearchText[String(user.id)] || '', search) : '';
      const summary = normalizeSearch([user.full_name || user.name, user.email, user.departmentName, user.specialization, ...(user.skills || [])].join(' '));
      return !term || match || summary.includes(term) ? [{ ...user, match }] : [];
    });
  }, [members, users, search, departmentFilter, selectedUsers, profileSearchText]);

  const [adding, setAdding] = useState(false);
  const [memberBusy, setMemberBusy] = useState(false);
  const addSelectedMembers = async () => {
    if (!project || !selectedUsers.length || adding || memberBusy) return;
    setAdding(true);
    setError('');
    try {
      setProjectRole('MEMBER');
      for (const user of selectedUsers) {
        await projectMemberApi.addMember(project.id, { userId: Number(user.id), projectRole: user.role === 'MANAGER' ? selectedRole : 'MEMBER' });
        setSelectedUsers(current => current.filter(item => item.id !== user.id));
      }
      setSelectedUserId('');
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Không thể thêm các thành viên đã chọn'); }
    finally {
      try { await load(); } catch { setError('Danh sách chưa cập nhật được. Vui lòng mở lại để kiểm tra thành viên.'); }
      setAdding(false);
    }
  };

  const removeMember = async (member: ProjectMember) => {
    if (!project || memberBusy || adding || !await confirmAction({
      title: 'Xóa thành viên khỏi dự án?', subject: member.fullName + ' · ' + project.name,
      action: 'Xóa thành viên', tone: 'red',
    })) return;
    setMemberBusy(true);
    try {
      await projectMemberApi.removeMember(project.id, member.userId);
      await load();
    } catch { setError('Chưa thể gỡ thành viên. Vui lòng thử lại.'); }
    finally { setMemberBusy(false); }
  };

  const updateRole = async (member: ProjectMember, nextRole: string) => {
    if (!project || memberBusy || adding) return;
    if (member.projectRole === nextRole || !await confirmAction({
      title: 'Đổi vai trò trong dự án?', subject: member.fullName + ' · ' + project.name,
      changes: [['Vai trò', displayLabel(member.projectRole), displayLabel(nextRole)]],
      action: 'Đổi vai trò', tone: 'amber',
    })) return;
    setMemberBusy(true);
    setError('');
    try {
      await projectMemberApi.updateMember(project.id, member.userId, nextRole);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Không thể thay đổi vai trò dự án');
    } finally { setMemberBusy(false); }
  };

  if (!project) return null;
  const hasManager = members.some(member => member.projectRole?.toUpperCase() === 'PROJECT_MANAGER');
  const managerCount = selectedUsers.filter(user => user.role === 'MANAGER').length;
  const canAssignManager = canManage && !hasManager && managerCount === 1 && !loading;
  const selectedRole = canAssignManager ? projectRole : 'MEMBER';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onMouseDown={() => { if (!adding && !memberBusy) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="project-members-title" className="popup-panel w-full max-w-2xl rounded-3xl bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <div><h3 id="project-members-title" className="text-sm font-bold text-slate-800">Thành viên dự án</h3><p className="text-xs text-slate-400 mt-1">{project.name}</p></div>
          <button disabled={adding || memberBusy} onClick={onClose} aria-label="Đóng" className="p-2 rounded-xl hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex min-h-0 flex-col px-5 pb-4">
        {error && <div className="mt-3 rounded-xl bg-red-50 text-red-700 px-3 py-2 text-xs">{error}</div>}
        {canManage && !loading && <fieldset disabled={adding || memberBusy} className="member-picker mt-3 shrink-0 space-y-2"><div className="flex flex-wrap gap-2"><label className="relative min-w-40 flex-1"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"/><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên hoặc thông tin hồ sơ..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs" /></label>
            <select aria-label="Lọc nhân sự theo phòng ban" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <option value="ALL">Tất cả phòng ban</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              {users.some(user => user.role !== 'ADMIN' && !user.departmentId) && <option value="0">Chưa có phòng ban</option>}
            </select>
          </div>{(search.trim() || departmentFilter !== 'ALL') && <div className="member-results max-h-[18dvh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1">{availableUsers.map((user) => <button key={user.id} type="button" onClick={() => { setSelectedUserId(String(user.id)); setSelectedUsers((current) => current.some((item) => item.id === user.id) ? current : [...current, user]); }} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-blue-50"><span><b className="block text-xs text-slate-700">{user.full_name || user.name}</b><span className="text-[10px] text-slate-400">{user.role !== 'ADMIN' && <>{user.departmentName || user.department_name || 'Chưa có phòng ban'} · </>}{user.match || user.email}</span></span><span className="text-[10px] font-semibold text-blue-600">Chọn</span></button>)}{!availableUsers.length && <p className="px-3 py-4 text-center text-[11px] text-slate-400">Không tìm thấy nhân sự phù hợp.</p>}{availableUsers.length > 5 && <p className="px-3 py-2 text-center text-[10px] text-slate-400">Cuộn để xem thêm kết quả</p>}</div>}<div className="flex flex-wrap gap-2">
          <select aria-label="Chọn nhân sự để thêm" value={selectedUserId} onChange={(event) => { const value = event.target.value; setSelectedUserId(value); const user = users.find((item) => String(item.id) === value); if (user) setSelectedUsers((current) => current.some((item) => item.id === user.id) ? current : [...current, user]); }} className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="">Chọn nhân sự</option>
            {availableUsers.map((user) => <option key={user.id} value={user.id}>{user.full_name || user.name}</option>)}
          </select>
          <select aria-label="Vai trò của thành viên mới" value={selectedRole} onChange={(event) => setProjectRole(event.target.value)} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="MEMBER">Thành viên</option>
            {canAssignManager && <option value="PROJECT_MANAGER">Quản lý dự án</option>}
          </select>
<button onClick={addSelectedMembers} disabled={adding || memberBusy || !selectedUsers.length} className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold disabled:opacity-50">Thêm thành viên</button>
        </div>{selectedUsers.length > 0 && <div className="member-selection max-h-[12dvh] overflow-y-auto overscroll-contain rounded-xl border border-blue-100 bg-blue-50/50 p-3"><p className="text-[10px] font-bold text-blue-700">Đã chọn ({selectedUsers.length})</p>{selectedUsers.map((user) => <div key={user.id} className="mt-2 flex items-center justify-between text-xs"><span>{user.full_name || user.name}{user.role !== 'ADMIN' && <> - {user.departmentName || user.department_name || 'Chưa có phòng ban'}</>}</span><button type="button" onClick={() => setSelectedUsers((current) => current.filter((item) => item.id !== user.id))} className="text-red-500">Bỏ</button></div>)}</div>}</fieldset>}
        <div className="popup-body mt-3 divide-y divide-slate-100">
          {members.map((member) => (
            <div key={member.userId} className="py-3 flex items-center gap-3">
              <UserAvatar id={member.userId} name={member.fullName} className="h-9 w-9 bg-blue-50 text-xs text-blue-600"/>
              <div className="flex-1 min-w-0"><div className="text-xs font-bold text-slate-800 truncate">{member.fullName}</div><div className="text-[11px] text-slate-400 truncate">{member.email}</div></div>
              {canManage && String(member.userId) !== String((project.leader_id ?? project.pmId)) ? <select disabled={adding || memberBusy} aria-label={`Vai trò của ${member.fullName}`} value={member.projectRole} onChange={(event) => void updateRole(member, event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-600"><option value="MEMBER">Thành viên</option>{(member.projectRole === 'PROJECT_MANAGER' || (!hasManager && users.find((user) => String(user.id) === String(member.userId))?.role === 'MANAGER')) && <option value="PROJECT_MANAGER">Quản lý dự án</option>}</select> : <span className="px-2 py-1 rounded-lg bg-slate-100 text-[10px] text-slate-600">{String(member.userId) === String((project.leader_id ?? project.pmId)) ? 'Chủ trì dự án' : (member.projectRole === 'PROJECT_MANAGER' ? 'Quản lý dự án' : 'Thành viên')}</span>}
              {canManage && String(member.userId) !== String((project.leader_id ?? project.pmId)) && <button disabled={adding || memberBusy} aria-label={`Gỡ ${member.fullName} khỏi dự án`} onClick={() => removeMember(member)} className="p-2 rounded-lg hover:bg-red-50 text-red-500"><Trash2 className="w-4 h-4" /></button>}
            </div>
          ))}
          {loading && <p role="status" className="py-8 text-center text-xs text-slate-500">Đang tải thành viên...</p>}
          {!loading && !error && !members.length && <div className="py-12 text-center text-xs text-slate-400">Dự án chưa có thành viên.</div>}
        </div>
      </div>
    </div>
    </div>
  );
};
