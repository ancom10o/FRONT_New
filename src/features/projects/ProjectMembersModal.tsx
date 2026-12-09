import { canManageProject } from './projectPermissions';
import React, { useEffect, useMemo, useState } from 'react';
import { Search, Trash2, Users, X } from 'lucide-react';
import { Project, User } from '../../types';
import { userApi } from '../../services/api/user.api';
import { ProjectMember, projectMemberApi } from '../../services/api/project-member.api';
import { useAuthStore } from '../../store/auth.store';
import { employeeProfileApi } from '../../services/api/employee-profile.api';

interface Props {
  project: Project | null;
  onClose: () => void;
}

const matchedProfileValue = (profileText: string, term: string) => {
  if (!term) return '';
  try {
    const parsed = JSON.parse(profileText) as unknown;
    const visit = (value: unknown): string => {
      if (Array.isArray(value)) { for (const item of value) { const result = visit(item); if (result) return result; } }
      else if (value && typeof value === 'object') {
        const object = value as Record<string, unknown>;
        const values = Object.values(object).map(String);
        if (values.some((item) => item.toLocaleLowerCase('vi').includes(term.toLocaleLowerCase('vi')))) {
          const name = object.name || object.title || object.skill || object.certificate;
          return name ? `${name} ${values.find((item) => item.toLocaleLowerCase('vi').includes(term.toLocaleLowerCase('vi')))}` : values.join(' · ');
        }
        for (const item of Object.values(object)) { const result = visit(item); if (result) return result; }
      }
      return '';
    };
    const structured = visit(parsed);
    if (structured) return structured;
  } catch { /* fallback to text search */ }
  const source = profileText.replace(/[{}\[\]"]+/g, ' ').replace(/\s+/g, ' ');
  const index = source.toLocaleLowerCase('vi').indexOf(term.toLocaleLowerCase('vi'));
  if (index < 0) return '';
  const start = Math.max(0, source.lastIndexOf(',', index) + 1);
  const end = source.indexOf(',', index + term.length);
  return source.slice(start, end < 0 ? index + term.length + 30 : end).trim().replace(/^[:\s]+/, '');
};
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
      return '';
    };
    return visit(parsed);
  } catch { return ''; }
};

export const ProjectMembersModal: React.FC<Props> = ({ project, onClose }) => {
  const currentUser = useAuthStore((state) => state.currentUser);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [projectRole, setProjectRole] = useState('MEMBER');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [profileSearchText, setProfileSearchText] = useState<Record<string, string>>({});

  const load = async () => {
    if (!project) return;
    const [memberData, userData] = await Promise.all([
      projectMemberApi.getMembers(project.id),
      userApi.getUsers(),
    ]);
    setMembers(memberData);
    setUsers(userData);

  };

  useEffect(() => {
    if (project) load().catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Không thể tải thành viên dự án'));
  }, [project?.id]);

  const searching = Boolean(search.trim());
  const profileCache = React.useRef(new Map<string, string>());
  useEffect(() => {
    if (!searching || !users.length) return;
    let active = true;
    const pending = users.filter(user => !profileCache.current.has(String(user.id)));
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
  }, [users, searching]);

  const availableUsers = useMemo(() => {
    const memberIds = new Set([...members.map((member) => String(member.userId)), ...selectedUsers.map((user) => String(user.id))]);
    const term = normalizeSearch(search);
    return users.filter((user) => !memberIds.has(String(user.id)) && (departmentFilter === 'ALL' || String(user.departmentId ?? user.department_id) === departmentFilter) && (!term || normalizeSearch(`${user.full_name || user.name} ${user.email} ${user.specialization || ''} ${(user.skills || []).join(' ')}`).includes(term) || !!profileMatch(profileSearchText[String(user.id)] || '', search))).map((user) => ({ ...user, full_name: `${user.full_name || user.name}`, email: profileMatch(profileSearchText[String(user.id)] || '', search) ? `🔎 ${profileMatch(profileSearchText[String(user.id)] || '', search)}` : matchedProfileValue(profileSearchText[String(user.id)] || '', search) }));
  }, [members, users, search, departmentFilter, selectedUsers, profileSearchText]);

  const [adding, setAdding] = useState(false);
  const addSelectedMembers = async () => {
    if (!project || !selectedUsers.length || adding) return;
    setAdding(true);
    setError('');
    try {
      for (const user of selectedUsers) {
        await projectMemberApi.addMember(project.id, { userId: Number(user.id), projectRole: 'MEMBER' });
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
    if (!project || !window.confirm(`Xóa ${member.fullName} khỏi dự án?`)) return;
    try {
      await projectMemberApi.removeMember(project.id, member.userId);
      await load();
    } catch { setError('Chưa thể gỡ thành viên. Vui lòng thử lại.'); }
  };

  const updateRole = async (member: ProjectMember, nextRole: string) => {
    if (!project) return;
    setError('');
    try {
      await projectMemberApi.updateMember(project.id, member.userId, nextRole);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Không thể thay đổi vai trò dự án');
    }
  };

  if (!project) return null;
  const canManage = canManageProject(currentUser, project);
  const selectedUser = users.find((user) => String(user.id) === selectedUserId);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="project-members-title" className="popup-panel w-full max-w-2xl rounded-3xl bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <div><h3 id="project-members-title" className="text-sm font-bold text-slate-800">Thành viên dự án</h3><p className="text-xs text-slate-400 mt-1">{project.name}</p></div>
          <button onClick={onClose} aria-label="Đóng" className="p-2 rounded-xl hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex min-h-0 flex-col px-5 pb-4">
        {error && <div className="mt-3 rounded-xl bg-red-50 text-red-700 px-3 py-2 text-xs">{error}</div>}
        {canManage && <div className="member-picker mt-3 shrink-0 space-y-2"><div className="flex gap-2"><label className="relative flex-1"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"/><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên hoặc thông tin hồ sơ..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs" /></label><select aria-label="Lọc nhân sự theo phòng ban" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"><option value="ALL">Tất cả phòng ban</option>{Array.from(new Map(users.map((user) => [String(user.departmentId ?? user.department_id), user.departmentName || user.department_name || 'Chưa có phòng ban']))).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>{(search.trim() || departmentFilter !== 'ALL') && <div className="member-results max-h-[18dvh] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1">{availableUsers.map((user) => <button key={user.id} type="button" onClick={() => { setSelectedUserId(String(user.id)); setSelectedUsers((current) => current.some((item) => item.id === user.id) ? current : [...current, user]); }} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-blue-50"><span><b className="block text-xs text-slate-700">{user.full_name || user.name}</b><span className="text-[10px] text-slate-400">{user.departmentName || user.department_name || 'Chưa có phòng ban'} · {user.email}</span></span><span className="text-[10px] font-semibold text-blue-600">Chọn</span></button>)}{!availableUsers.length && <p className="px-3 py-4 text-center text-[11px] text-slate-400">Không tìm thấy nhân sự phù hợp.</p>}{availableUsers.length > 5 && <p className="px-3 py-2 text-center text-[10px] text-slate-400">Cuộn để xem thêm kết quả</p>}</div>}<div className="flex gap-2">
          <select value={selectedUserId} onChange={(event) => { const value = event.target.value; setSelectedUserId(value); setProjectRole('MEMBER'); const user = users.find((item) => String(item.id) === value); if (user) setSelectedUsers((current) => current.some((item) => item.id === user.id) ? current : [...current, user]); }} className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="">Chọn nhân sự</option>
            {availableUsers.map((user) => <option key={user.id} value={user.id}>{user.full_name || user.name}</option>)}
          </select>
          <select value={projectRole} onChange={(event) => setProjectRole(event.target.value)} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <option value="MEMBER">Thành viên</option>
            {canManage && selectedUser?.role === 'MANAGER' && <option value="PROJECT_MANAGER">Project Manager</option>}
          </select>
<button onClick={addSelectedMembers} disabled={adding || !selectedUsers.length} className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold disabled:opacity-50">Thêm thành viên</button>
        </div>{selectedUsers.length > 0 && <div className="member-selection max-h-[12dvh] overflow-y-auto overscroll-contain rounded-xl border border-blue-100 bg-blue-50/50 p-3"><p className="text-[10px] font-bold text-blue-700">Đã chọn ({selectedUsers.length})</p>{selectedUsers.map((user) => <div key={user.id} className="mt-2 flex items-center justify-between text-xs"><span>{user.full_name || user.name} - {user.departmentName || user.department_name || 'Chưa có phòng ban'}</span><button type="button" onClick={() => setSelectedUsers((current) => current.filter((item) => item.id !== user.id))} className="text-red-500">Bỏ</button></div>)}</div>}</div>}
        <div className="popup-body mt-3 divide-y divide-slate-100">
          {members.map((member) => (
            <div key={member.userId} className="py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center"><Users className="w-4 h-4" /></div>
              <div className="flex-1 min-w-0"><div className="text-xs font-bold text-slate-800 truncate">{member.fullName}</div><div className="text-[11px] text-slate-400 truncate">{member.email}</div></div>
              {canManage && String(member.userId) !== String((project.leader_id ?? project.pmId)) ? <select value={member.projectRole} onChange={(event) => void updateRole(member, event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-600"><option value="MEMBER">Thành viên</option>{users.find((user) => String(user.id) === String(member.userId))?.role === 'MANAGER' && <option value="PROJECT_MANAGER">Quản lý dự án</option>}</select> : <span className="px-2 py-1 rounded-lg bg-slate-100 text-[10px] text-slate-600">{String(member.userId) === String((project.leader_id ?? project.pmId)) ? 'Chủ trì dự án' : (member.projectRole === 'PROJECT_MANAGER' ? 'Quản lý dự án' : 'Thành viên')}</span>}
              {canManage && String(member.userId) !== String((project.leader_id ?? project.pmId)) && <button aria-label={`Gỡ ${member.fullName} khỏi dự án`} onClick={() => removeMember(member)} className="p-2 rounded-lg hover:bg-red-50 text-red-500"><Trash2 className="w-4 h-4" /></button>}
            </div>
          ))}
          {!members.length && <div className="py-12 text-center text-xs text-slate-400">Dự án chưa có thành viên.</div>}
        </div>
      </div>
    </div>
    </div>
  );
};
