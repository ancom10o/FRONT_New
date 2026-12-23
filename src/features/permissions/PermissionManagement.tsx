import { StaffProfileDialog } from '../members/StaffProfileDialog';
import { rowAction } from '../../components/common/rowAction';
import { UserAvatar } from '../../components/common/UserAvatar';
import { confirmAction } from '../../components/common/ConfirmDialog';
import { displayLabel } from '../../components/common/displayLabel';
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, ShieldCheck } from 'lucide-react';
import { userApi } from '../../services/api/user.api';
import { departmentApi } from '../../services/api/department.api';
import { Department, Role, User } from '../../types';
import { useAuthStore } from '../../store/auth.store';
import { useFilterStore } from '../../store/filter.store';

const roles: Array<{ value: Role; label: string; description: string }> = [
  { value: 'ADMIN', label: 'Quản trị viên', description: 'Toàn quyền quản trị hệ thống' },
  { value: 'HR', label: 'Nhân sự (HR)', description: 'Quản lý hồ sơ và duyệt yêu cầu. HR được chuyển phòng ban và đổi vai trò giữa Nhân viên và Quản lý.' },
  { value: 'MANAGER', label: 'Quản lý', description: 'Quản lý dự án, công việc và nhân sự; vai trò phụ trách được gán riêng theo từng dự án' },
  { value: 'EMPLOYEE', label: 'Nhân viên', description: 'Thực hiện và cập nhật công việc được giao' },
];

export const PermissionManagement: React.FC<{ onUserUpdated?: (user: User) => void }> = ({ onUserUpdated }) => {
  const { isAdmin, currentUser } = useAuthStore();
  const access = useAuthStore(s => s.departmentAccess);
  const canManageRoles = isAdmin() || currentUser.role === 'HR';
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const { filters, setFilter } = useFilterStore();
  const search = filters.searchTerm;
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [savingId, setSavingId] = useState<number | string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [userData, departmentData] = await Promise.all([userApi.getUsers(), departmentApi.getDepartments()]);
      setUsers(userData);
      setDepartments(departmentData);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải dữ liệu phân quyền');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('app:reload', loadData);
    return () => window.removeEventListener('app:reload', loadData);
  }, []);

  const visibleUsers = useMemo(() => users.filter((user) => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${user.full_name || user.name} ${user.email}`.toLowerCase().includes(term);
    const matchesRole = roleFilter === 'ALL' || (user.system_role || user.role) === roleFilter;
    return matchesSearch && matchesRole;
  }), [users, search, roleFilter]);

  const updateRole = async (user: User, role: Role) => {
    if (savingId !== null) return;
    const before = user.system_role || user.role;
    if (before === role || role === 'ADMIN' || !access) return;
    const entering = role === 'HR';
    const leaving = before === 'HR';
    const frozen: number[] = [];
    if (entering || leaving) {
      try {
        const active = (await userApi.getProjectHistory(user.id)).filter(p => p.participating);
        const blocked = active.find(p => p.projectStatus !== 'FROZEN');
        if (blocked) throw new Error('Chưa thể chuyển phòng vì còn tham gia dự án “' + blocked.projectName + '”.');
        frozen.push(...active.map(p => p.projectId));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không kiểm tra được dự án.');
        return;
      }
    }
    if (!await confirmAction({
      title: 'Đổi vai trò hệ thống?', subject: user.full_name || user.name, tone: 'amber',
      changes: [['Vai trò', displayLabel(before), displayLabel(role)]],
      message: (entering ? 'Nhân viên sẽ chuyển vào phòng Nhân sự và được cấp quyền HR.'
        : leaving ? 'Tài khoản sẽ mất quyền HR và chưa được xếp phòng ban. Để chọn phòng mới, hãy chuyển phòng trong mục Nhân sự.'
        : 'Quyền truy cập của tài khoản sẽ thay đổi.')
        + (frozen.length ? ' Xác nhận giữ tư cách thành viên trong ' + frozen.length + ' dự án tạm dừng.' : ''),
      action: 'Đổi vai trò',
    })) return;
    setSavingId(user.id);
    setError('');
    setSuccess('');
    try {
      const saved = await userApi.updateUser(user.id, {
        fullName: user.full_name || user.name,
        email: user.email,
        departmentId: entering ? Number(access.hrDepartmentId) : leaving ? null : undefined,
        confirmedFrozenProjectIds: frozen.length ? frozen : undefined,
        systemRole: role,
        status: user.status,
      });
      setUsers(current => current.map(item => item.id === user.id ? saved : item));
      onUserUpdated?.(saved);
      setSuccess(`Đã cập nhật quyền cho ${user.full_name || user.name}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Không thể cập nhật quyền');
    } finally {
      setSavingId(null);
    }
  };

  if (!canManageRoles) {
    return <div className="bg-white rounded-3xl border border-red-100 p-10 text-center text-sm text-red-600">Bạn không có quyền truy cập trang phân quyền.</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <div className="bg-white rounded-3xl border border-slate-100 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></div>
          <div>
            <h2 className="text-sm font-bold text-slate-800">Quản lý vai trò người dùng</h2>
            {currentUser.role !== 'HR' && (
              <p className="text-xs text-slate-400 mt-1">Hệ thống không cho phép cấp thêm quyền quản trị viên.</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
          <label className="relative"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" /><input value={search} onChange={(event) => setFilter('searchTerm', event.target.value)} placeholder="Tìm nhân sự..." className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-400" /></label>
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"><option value="ALL">Tất cả vai trò</option>{roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-100 text-red-700 rounded-2xl px-4 py-3 text-xs">{error}</div>}
      {success && <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-2xl px-4 py-3 text-xs">{success}</div>}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden xl:grid-cols-3">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm xl:col-span-2">
          <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-sm font-bold text-slate-800">Nhân sự ({visibleUsers.length})</h3></div>
          <div className="bounded-list-region divide-y divide-slate-100">
            {visibleUsers.map((user) => {
              const currentRole = user.system_role || user.role;
              const department = departments.find((item) => String(item.id) === String(user.departmentId ?? user.department_id));
              const isCurrentAccount = String(user.id) === String(currentUser.id);
              const isLockedAdmin = currentUser.role === 'HR' && currentRole === 'ADMIN';
              const availableRoles = roles.filter(({ value }) => {
                if (value === currentRole) return true;
                if (value === 'ADMIN') return false;
                if (currentRole === 'HR') return value === 'EMPLOYEE';
                if (value === 'HR') return currentRole === 'EMPLOYEE';
                return true;
              });
              return (
                <div key={user.id} {...rowAction(`Xem hồ sơ ${user.name}`, () => setSelectedUser(user))} className="cursor-pointer focus-visible:outline-blue-500 p-4 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <UserAvatar id={user.id} name={user.full_name || user.name} className="w-10 h-10 bg-blue-100 text-blue-700"/>
                    <div className="min-w-0"><div className="text-sm font-bold text-slate-800 truncate">{user.full_name || user.name}{isCurrentAccount && <span className="ml-2 text-[10px] text-blue-600">(Tài khoản hiện tại)</span>}</div><div className="text-[11px] text-slate-400 truncate">{user.email}{currentRole !== 'ADMIN' && <> • {department?.name || 'Chưa có phòng ban'}</>}</div></div>
                  </div>
                  <select
                    aria-label={`Vai trò của ${user.full_name || user.name}`}
                    value={currentRole}
                    disabled={!access || availableRoles.length === 1 || savingId !== null || loading || isCurrentAccount || isLockedAdmin || String(department?.manager_id) === String(user.id)}
                    onChange={(event) => updateRole(user, event.target.value as Role)}
                    className="md:w-52 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs disabled:opacity-60"
                    title={String(department?.manager_id) === String(user.id) ? 'Cần miễn nhiệm trước khi đổi vai trò' : isCurrentAccount ? 'Không thể tự thay đổi vai trò tài khoản hiện tại' : isLockedAdmin ? 'Chỉ quản trị viên mới có thể thay đổi vai trò quản trị viên' : undefined}
                  >
                    {availableRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                  </select>
                </div>
              );
            })}
            {loading && <p role="status" className="p-8 text-center text-xs text-slate-500">Đang tải nhân sự...</p>}
            {!loading && !error && !visibleUsers.length && <div className="py-16 text-center text-xs text-slate-400">Không tìm thấy nhân sự phù hợp.</div>}
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-bold text-slate-800">Mô tả vai trò</h3>
          <div className="space-y-3 mt-4">
            {roles.map((role) => (
              <div key={role.value} className="rounded-2xl border border-slate-100 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700"><Check className="w-3.5 h-3.5 text-blue-600" />{role.label}</div>
                <p className="text-[11px] text-slate-400 mt-1 leading-5">{role.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      {selectedUser && <StaffProfileDialog selectedUser={selectedUser} departments={departments} onClose={() => setSelectedUser(null)} />}
    </div>
  );
};
