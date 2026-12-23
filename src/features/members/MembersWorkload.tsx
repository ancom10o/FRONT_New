import { rowAction } from '../../components/common/rowAction';
import { UserAvatar } from '../../components/common/UserAvatar';
import { searchByName } from './searchByName';
import { confirmAction, type Change } from '../../components/common/ConfirmDialog';
import { StaffProfileDialog } from './StaffProfileDialog';
import { useDialog } from '../../hooks/useDialog';
import { displayLabel } from '../../components/common/displayLabel';
import React, { useEffect, useMemo, useState } from 'react';
import { BriefcaseBusiness, ChevronDown, ChevronRight, Edit2, Eye, FileText, LoaderCircle, Plus, Search, ShieldCheck, Users } from 'lucide-react';
import { departmentApi } from '../../services/api/department.api';
import { userApi } from '../../services/api/user.api';
import { hrApi, type WorkloadMembership } from '../../services/api/hr.api';
import { taskApi } from '../../services/api/task.api';
import { projectMemberApi } from '../../services/api/project-member.api';
import { employeeProfileApi } from '../../services/api/employee-profile.api';
import { Department, User } from '../../types';
import { useAuthStore } from '../../store/auth.store';
import { PermissionManagement } from '../permissions/PermissionManagement';
import { ProfileApprovalBoard } from './ProfileApprovalBoard';

import { workloadUnits as calculateLoad } from '../dashboard/metrics';

type PerformanceTask = import('../../types').Task;
type EmployeePerformance = { projects: WorkloadMembership[]; tasks: PerformanceTask[] };

const getDepartmentWorkloads = async () => {
  const [memberships, tasks] = await Promise.all([
    projectMemberApi.getDepartmentMemberships(), taskApi.getDepartmentTasks(),
  ]);
  return { memberships, tasks };
};

const loadLevel = (load: number, capacity?: number) => {
  if (!capacity) return 'UNKNOWN';
  if (!load) return 'FREE';
  if (load > capacity) return 'OVER';
  return load > capacity / 2 ? 'NEAR' : 'STABLE';
};
const loadLabels = { UNKNOWN: 'Chưa có giới hạn', FREE: 'Rảnh', STABLE: 'Ổn định', NEAR: 'Gần ngưỡng', OVER: 'Quá tải' };

const emptyForm = {
  capacityUnits: '',
  fullName: '',
  email: '',
  password: '',
  departmentId: '',
  systemRole: 'EMPLOYEE',
  status: 'ACTIVE',
  dateOfBirth: '',
  specialization: '',
  education: '',
  experienceYears: '0',
  skills: '',
  phone: '',
  address: '',
};

const persistEmployeeProfile = async (userId: number | string, form: typeof emptyForm) => {
  const existing = await employeeProfileApi.getByUserId(userId).then((response) => response.profile || null).catch(() => null);
  const skills = form.skills.trim()
    ? form.skills.split(',').map((skill) => skill.trim()).filter(Boolean)
    : existing?.skills || [];
  const educations = form.education.trim() ? [{ degree: form.education.trim() }] : existing?.educations || [];
  await employeeProfileApi.updateByUserId(userId, {
    phone: form.phone || existing?.phone || null,
    dateOfBirth: form.dateOfBirth || existing?.dateOfBirth || null,
    gender: existing?.gender ?? null,
    address: form.address || existing?.address || null,
    cccd: existing?.cccd ?? null,
    departmentBusiness: form.specialization || existing?.departmentBusiness || null,
    skills,
    educations,
    certifications: existing?.certifications || [],
    languages: existing?.languages || [],
    notes: { ...(existing?.notes || {}), experienceYears: Number(form.experienceYears) || 0 },
  });
};

export const MembersWorkload: React.FC = () => {
  const { memberFilters, departmentAccess, canManageStaff, isAdmin, currentUser, notificationTarget, setNotificationTarget } = useAuthStore();
  const canReviewProfiles = isAdmin() || currentUser.role === 'HR';
  const canManageAccounts = canManageStaff() && currentUser.role !== 'MANAGER';
  const isHrHead = currentUser.role === 'HR' && !!departmentAccess?.hrHead;
  const canViewPerformance = isAdmin() || isHrHead || currentUser.role === 'MANAGER';
  const canManagePermissions = isAdmin() || currentUser.role === 'HR';
  const fullAccountAccess = isAdmin() || isHrHead;
  const [activeSection, setActiveSection] = useState<'staff' | 'create' | 'performance' | 'permissions' | 'approvals'>('staff');
  useEffect(() => {
    if (!notificationTarget?.profileRequestId) return;
    setActiveSection('approvals');
    setNotificationTarget(null);
  }, [notificationTarget, setNotificationTarget]);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const visibleDepartments = currentUser.role === 'MANAGER'
    ? departments.filter((department) => String(department.id) === String(currentUser.departmentId ?? currentUser.department_id))
    : departments;
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState(memberFilters?.department ?? 'ALL');
  const [roleFilter, setRoleFilter] = useState<string>(memberFilters?.role ?? 'ALL');
  const [workStatusFilter, setWorkStatusFilter] = useState<string>(memberFilters?.status ?? 'ACTIVE');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState(emptyForm);
  const adminAccount = form.systemRole === 'ADMIN' || editingUser?.role === 'ADMIN';
  const canEditCapacity = fullAccountAccess && !adminAccount;
  const targetDepartment = adminAccount ? '' : form.departmentId;
  const editingHead = !!editingUser && departments.some(d => String(d.manager_id) === String(editingUser.id));
  const hrId = String(departmentAccess?.hrDepartmentId);
  const inHr = targetDepartment === hrId;
  const transferOnly = !fullAccountAccess && editingUser?.role === 'HR';
  const leavingHr = editingUser?.role === 'HR' && !inHr;
  const [pausedProjects, setPausedProjects] = useState<{ projectId: number; projectName: string }[]>([]);
  const [transferBlock, setTransferBlock] = useState('');
  useEffect(() => {
    if (!editingUser || !isFormOpen || activeSection === 'performance' || !canManagePermissions || editingUser.role === 'ADMIN') return;
    let live = true;
    setPausedProjects([]);
    setTransferBlock('Đang kiểm tra dự án…');
    userApi.getProjectHistory(editingUser.id).then(history => {
      if (!live) return;
      setPausedProjects(history.filter(item => item.participating && item.projectStatus === 'FROZEN'));
      const project = history.find(item => item.participating && item.projectStatus !== 'FROZEN');
      if (live) setTransferBlock(project ? `Chưa thể chuyển phòng vì còn tham gia dự án “${project.projectName}”.` : '');
    }).catch(() => { if (live) setTransferBlock('Chưa kiểm tra được dự án. Mở lại hồ sơ để thử lại.'); });
    return () => { live = false; };
  }, [editingUser, isFormOpen, activeSection, canManagePermissions]);

  const changeDepartment = (departmentId: string) => {
    const original = String(editingUser?.departmentId || editingUser?.department_id || '');
    const base = editingUser?.role ?? (form.systemRole === 'HR' ? 'EMPLOYEE' : form.systemRole);
    const systemRole = editingUser && departmentId === original ? base
      : departmentId === hrId ? 'HR' : base === 'HR' ? 'EMPLOYEE' : base;
    setForm({ ...form, departmentId, systemRole });
  };
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [staffError, setStaffError] = useState('');
  const [performance, setPerformance] = useState<Record<string, EmployeePerformance>>({});
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [performanceError, setPerformanceError] = useState('');
  const [expandedPerformance, setExpandedPerformance] = useState<Record<string, boolean>>({});
  const [selectedPerformanceProject, setSelectedPerformanceProject] = useState<Record<string, string>>({});
  const [performanceNameFilter, setPerformanceNameFilter] = useState('');
  const [performanceDepartmentFilter, setPerformanceDepartmentFilter] = useState('ALL');
  const [performanceProjectFilter, setPerformanceProjectFilter] = useState('ALL');
  const [performanceLoadFilter, setPerformanceLoadFilter] = useState('ALL');
  const [expandedTaskGroups, setExpandedTaskGroups] = useState<Record<string, boolean>>({});

  const loadData = async () => {
    const [userData, departmentData] = await Promise.all([userApi.getUsers(), departmentApi.getDepartments()]);
    const scopedUsers = currentUser.role === 'MANAGER'
      ? userData.filter((user) => String(user.departmentId ?? user.department_id) === String(currentUser.departmentId ?? currentUser.department_id)
          && String(user.id) !== String(currentUser.id))
      : userData;
    setUsers(scopedUsers);
    setDepartments(departmentData);
  };

  useEffect(() => { loadData().catch(() => undefined); }, []);

  useEffect(() => {
    if (activeSection !== 'performance') return;
    if (!canViewPerformance) {
      setPerformance({});
      setIsFormOpen(false);
      setActiveSection('staff');
      return;
    }
    let active = true;
    setPerformanceLoading(true);
    setPerformanceError('');
    const request = currentUser.role === 'MANAGER' ? getDepartmentWorkloads() : hrApi.getWorkloads();
    request.then(({ memberships, tasks }) => {
      if (!active) return;
      const byUser: Record<string, EmployeePerformance> = {};
      users.forEach((user) => { byUser[String(user.id)] = { projects: [], tasks: [] }; });
      memberships.forEach((member) => {
        const key = String(member.userId);
        if (byUser[key]) byUser[key].projects.push(member);
      });
      tasks.forEach((task) => {
        const key = String(task.assigneeId ?? '');
        if (byUser[key]) byUser[key].tasks.push(task);
      });
      setPerformance(byUser);
    }).catch((error) => {
      if (active) setPerformanceError(error instanceof Error ? error.message : 'Không tải được dữ liệu theo dõi hiệu suất.');
    }).finally(() => { if (active) setPerformanceLoading(false); });
    return () => { active = false; };
  }, [activeSection, canViewPerformance, currentUser.role, users]);

  const openCreate = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setActiveSection('create');
  };

  const openEdit = (user: User) => {
    setStaffError('');
    setEditingUser(user);
    setForm({
      capacityUnits: String(user.capacityUnits ?? ''),
      fullName: user.full_name || user.name,
      email: user.email,
      password: '',
      departmentId: String(user.departmentId || user.department_id || ''),
      systemRole: user.system_role || user.role,
      status: user.status || 'ACTIVE',
      dateOfBirth: String(user.date_of_birth || ''),
      specialization: user.specialization || '',
      education: user.education || '',
      experienceYears: String(user.experience_years || 0),
      skills: (user.skills || []).join(', '),
      phone: user.phone || '',
      address: user.address || '',
    });
    setIsFormOpen(true);
  };

  const [staffSaving, setStaffSaving] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (staffSaving) return;
    setStaffSaving(true);
    let savedUserId = editingUser?.id;
    setStaffError('');
    try {
      if (editingUser) {
        const changes: Change[] = [];
        const capacity = Number(form.capacityUnits);
        const capacityChanged = canEditCapacity && editingUser.capacityUnits != null && capacity !== editingUser.capacityUnits;
        if (capacityChanged) {
          if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647) {
            throw new Error('Giới hạn tải phải là số nguyên dương hợp lệ.');
          }
          changes.push(['Giới hạn tải', editingUser.capacityUnits + ' đơn vị', capacity + ' đơn vị']);
        }
        const previousName = editingUser.full_name || editingUser.name;
        if (previousName !== form.fullName) changes.push(['Họ tên', previousName, form.fullName]);
        if (editingUser.email !== form.email) changes.push(['Email', editingUser.email, form.email]);
        const role = editingUser.system_role || editingUser.role;
        const department = String(editingUser.departmentId || editingUser.department_id || '');
        const departmentName = (id: string) => departments.find(d => String(d.id) === id)?.name || 'Chưa phân phòng ban';
        if (role !== form.systemRole) changes.push(['Vai trò', displayLabel(role), displayLabel(form.systemRole)]);
        if (department !== targetDepartment) changes.push(['Phòng ban', departmentName(department), adminAccount ? 'Gỡ phân công' : departmentName(targetDepartment)]);
        const statusChanged = (editingUser.status || 'ACTIVE') !== form.status;
        if (statusChanged) changes.push(['Tài khoản', displayLabel(editingUser.status), displayLabel(form.status)]);
        if (!changes.length) return setIsFormOpen(false);
        const moving = department !== targetDepartment;
        if (moving && transferBlock) throw new Error(transferBlock);
        const needsConfirmation = moving && pausedProjects.length > 0;
        const pausedMessage = `Nhân viên này đang tham gia ${pausedProjects.length} dự án tạm dừng (${pausedProjects.map(p => p.projectName).join(', ')}). Bạn có xác nhận ${targetDepartment ? 'chuyển phòng ban' : 'bỏ phân công phòng ban'} không? Tư cách thành viên dự án sẽ được giữ nguyên.`;
        if (!await confirmAction({
          title: needsConfirmation ? 'Xác nhận thay đổi phòng ban' : capacityChanged ? 'Cập nhật giới hạn tải?' : 'Cập nhật tài khoản?', subject: editingUser.full_name || editingUser.name, changes,
          tone: statusChanged ? (form.status === 'ACTIVE' ? 'green' : 'red') : 'amber',
          message: needsConfirmation ? pausedMessage : statusChanged && form.status !== 'ACTIVE' ? 'Nhân viên sẽ không thể đăng nhập.' : role !== form.systemRole ? 'Quyền truy cập của tài khoản sẽ thay đổi.' : capacityChanged ? 'Giới hạn mới áp dụng khi tính mức tải và cảnh báo giao việc. Các công việc đã giao được giữ nguyên.' : undefined,
          action: needsConfirmation ? 'Xác nhận' : 'Lưu thay đổi',
        })) return;
        const saved = await userApi.updateUser(editingUser.id, activeSection === 'performance' ? { capacityUnits: capacity } : {
          capacityUnits: capacityChanged ? capacity : undefined,
          fullName: form.fullName,
          email: form.email,
          confirmedFrozenProjectIds: needsConfirmation ? pausedProjects.map(p => p.projectId) : undefined,
          departmentId: !moving ? undefined : targetDepartment ? Number(targetDepartment) : null,
          systemRole: form.systemRole,
          status: form.status,
        });
        if (capacityChanged && saved.capacityUnits !== capacity) {
          throw new Error('Máy chủ chưa xác nhận giới hạn tải mới. Hãy tải lại danh sách để kiểm tra.');
        }
      } else {
        const createdUser = await userApi.createUser({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          departmentId: targetDepartment ? Number(targetDepartment) : undefined,
          systemRole: form.systemRole,
          status: form.status,
        });
        savedUserId = createdUser.id;
      }
      if (!editingUser && savedUserId !== undefined) await persistEmployeeProfile(savedUserId, form);
      setIsFormOpen(false);
      await loadData();
      if (!editingUser) setActiveSection('staff');
    } catch (error) {
      setStaffError(error instanceof Error ? error.message : 'Không thể lưu thông tin nhân sự. Vui lòng thử lại.');
    } finally {
      setStaffSaving(false);
    }
  };

  useEffect(() => {
    if (!memberFilters?.userId || !users.length) return;
    const target = users.find(user => String(user.id) === memberFilters.userId);
    if (target) setSelectedUser(target);
    useAuthStore.setState({ memberFilters: undefined });
  }, [memberFilters, users]);

  const nameQuery = search.trim();
  const visibleUsers = useMemo(() => searchByName(users, nameQuery).filter(user => {
    const departmentId = user.departmentId ?? user.department_id;
    const matchesDepartment = departmentFilter === 'ALL'
      || (departmentFilter === 'ASSIGNED' && !!Number(departmentId))
      || (departmentFilter === 'UNASSIGNED' && user.role !== 'ADMIN' && !Number(departmentId))
      || String(departmentId) === departmentFilter;
    const matchesRole = roleFilter === 'ALL' || (user.system_role || user.role) === roleFilter;
    const matchesWorkStatus = workStatusFilter === 'ALL' || user.status === workStatusFilter;
    return matchesDepartment && matchesRole && matchesWorkStatus;
  }), [users, nameQuery, departmentFilter, roleFilter, workStatusFilter]);

  const searchSuggestions = nameQuery ? visibleUsers.slice(0, 6) : [];

  const sectionTabs = (
    <div role="tablist" aria-label="Quản lý nhân sự" className="flex w-fit gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <button
        type="button"
        role="tab"
        aria-selected={activeSection === 'staff'}
        onClick={() => setActiveSection('staff')}
        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'staff' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
      >
        <Users className="h-4 w-4" aria-hidden="true" />
        Nhân sự
      </button>
      {canManageAccounts && (
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'create'}
          onClick={openCreate}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'create' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Thêm nhân sự
        </button>
      )}
      {canViewPerformance && <button type="button" role="tab" aria-selected={activeSection === 'performance'} onClick={() => setActiveSection('performance')} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'performance' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Theo dõi hiệu suất</button>}
      {canManagePermissions && (
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'permissions'}
          onClick={() => setActiveSection('permissions')}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'permissions' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Phân quyền
        </button>
      )}
      {canReviewProfiles && <button type="button" role="tab" aria-selected={activeSection === 'approvals'} onClick={() => setActiveSection('approvals')} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'approvals' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}><FileText className="h-4 w-4" aria-hidden="true" />Phê duyệt</button>}
    </div>
  );

  const accountDialogRef = useDialog<HTMLFormElement>(isFormOpen && activeSection !== 'create', () => setIsFormOpen(false));

  const capacityField = editingUser && canEditCapacity && <label className="text-xs text-slate-500">Giới hạn tải (đơn vị)
    <input type="number" min={1} max={2147483647} step={1} required disabled={editingUser.capacityUnits == null || staffSaving}
      value={form.capacityUnits} onChange={event => setForm({ ...form, capacityUnits: event.target.value })}
      className="mt-1 w-full rounded-xl border px-3 py-2 text-slate-800 disabled:bg-slate-100" />
    <span className="mt-1 block text-[10px]">{editingUser.capacityUnits == null ? 'Máy chủ chưa trả giới hạn tải.' : 'Thấp 1 · Trung bình 2 · Cao 4'}</span>
  </label>;

  if (activeSection === 'permissions' && canManagePermissions) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
        {sectionTabs}
        <PermissionManagement onUserUpdated={saved => setUsers(current => current.map(user => user.id === saved.id ? saved : user))} />
      </div>
    );
  }

  if (activeSection === 'approvals' && canReviewProfiles) return <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">{sectionTabs}<ProfileApprovalBoard targetRequestId={notificationTarget?.profileRequestId} /></div>;

  if (activeSection === 'performance' && canViewPerformance) {
    const toggleGroup = (key: string) => {
      const userId = key.split(':')[0];
      if (!expandedPerformance[userId]) setExpandedPerformance(current => ({ ...current, [userId]: true }));
      setExpandedTaskGroups(current => ({ ...current, [key]: !expandedPerformance[userId] || !current[key] }));
    };
    const capacityDialog = isFormOpen && editingUser && canEditCapacity && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        onMouseDown={event => { if (event.target === event.currentTarget && !staffSaving) setIsFormOpen(false); }}>
        <form ref={accountDialogRef} role="dialog" aria-modal="true" aria-label="Chỉnh giới hạn tải"
          onSubmit={submit} className="popup-panel w-full max-w-sm gap-4 rounded-3xl bg-white p-5 shadow-xl">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Chỉnh giới hạn tải</h3>
            <p className="mt-1 text-xs text-slate-600">{editingUser.full_name || editingUser.name}</p>
          </div>
          <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
            Tổng tải trên tất cả dự án <b>{calculateLoad(performance[String(editingUser.id)]?.tasks ?? [])}/{editingUser.capacityUnits} đơn vị</b>
          </p>
          {capacityField}
          {staffError && <p role="alert" className="text-xs text-red-700">{staffError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={staffSaving} onClick={() => setIsFormOpen(false)}
              className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold">Hủy</button>
            <button type="submit" disabled={staffSaving} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">Lưu</button>
          </div>
        </form>
      </div>
    );
    const performanceProjects = Array.from(new Map(Object.values(performance).flatMap((row) =>
      row.projects.map(project => [String(project.projectId), { id: project.projectId, name: project.projectName }] as const)
    )).values());
    const inScope = (row: EmployeePerformance): EmployeePerformance => performanceProjectFilter === 'ALL'
      ? row
      : {
          projects: row.projects.filter(project => String(project.projectId) === performanceProjectFilter),
          tasks: row.tasks.filter(task => String(task.projectId) === performanceProjectFilter),
        };
    const performanceUsers = searchByName(users, performanceNameFilter).filter((user) => {
      const departmentMatches = performanceDepartmentFilter === 'ALL' || String(user.departmentId ?? user.department_id) === performanceDepartmentFilter;
      const projectMatches = performanceProjectFilter === 'ALL' || (performance[String(user.id)]?.projects || []).some((project) => String(project.projectId) === performanceProjectFilter);
      const load = calculateLoad(inScope(performance[String(user.id)] || {projects: [], tasks: []}).tasks);
      const loadStatus = loadLevel(load, user.capacityUnits);
      const loadMatches = performanceLoadFilter === 'ALL' || loadStatus === performanceLoadFilter;
      return departmentMatches && projectMatches && loadMatches;
    });
    const taskStateLabel = (task: PerformanceTask) => task.status === 'CANCELLED' ? 'Đã hủy' : task.status === 'DONE' ? 'Đã hoàn thành' : task.status === 'IN_PROGRESS' || task.status === 'REVIEW' ? 'Đang làm' : 'Đã giao';
    const taskStateClasses = (task: PerformanceTask) => task.status === 'DONE' ? 'bg-emerald-50 text-emerald-700' : task.status === 'IN_PROGRESS' || task.status === 'REVIEW' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600';
    return <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">{sectionTabs}<section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-800">Theo dõi hiệu suất</h2></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{performanceUsers.length} / {users.length} nhân sự</span></div><div className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-3 sm:grid-cols-2 xl:grid-cols-4"><label className="relative"><Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"/><input value={performanceNameFilter} onChange={(event) => setPerformanceNameFilter(event.target.value)} placeholder="Tìm theo tên nhân viên..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs"/></label><select aria-label="Lọc theo phòng ban" value={performanceDepartmentFilter} onChange={(event) => setPerformanceDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Tất cả phòng ban</option>{visibleDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select><select aria-label="Lọc theo dự án" value={performanceProjectFilter} onChange={(event) => { setPerformanceProjectFilter(event.target.value); setSelectedPerformanceProject({}); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Tất cả dự án</option>{performanceProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><select aria-label="Lọc theo độ tải" value={performanceLoadFilter} onChange={(event) => setPerformanceLoadFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Mọi mức tải</option><option value="FREE">Rảnh</option><option value="STABLE">Ổn định</option><option value="NEAR">Gần ngưỡng</option><option value="OVER">Quá tải</option></select></div>{performanceError ? <div role="alert" className="m-4 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{performanceError}</div> : performanceLoading ? <div className="py-16 text-center text-xs text-slate-400"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin"/>Đang tải dữ liệu từ hệ thống...</div> : <div className="bounded-list-region"><table className="w-full min-w-[850px] text-left text-xs"><thead className="sticky top-0 z-10 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-5 py-3 font-semibold">Nhân viên</th><th className="px-4 py-3 font-semibold">Phòng ban</th><th className="px-4 py-3 font-semibold">Dự án tham gia</th><th className="px-4 py-3 font-semibold">Công việc được giao</th><th className="px-4 py-3 font-semibold">Độ tải nhân viên</th></tr></thead><tbody className="divide-y divide-slate-100">{performanceUsers.map((user) => { const row = inScope(performance[String(user.id)] || { projects: [], tasks: [] }); const activeTasks = row.tasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED'); const inProgress = row.tasks.filter((task) => task.status === 'IN_PROGRESS' || task.status === 'REVIEW'); const completed = row.tasks.filter((task) => task.status === 'DONE'); const overdue = row.tasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED' && (task.overdueDays || 0) > 0); const workloadUnits = calculateLoad(activeTasks); const level = loadLevel(workloadUnits, user.capacityUnits); const isOpen = !!expandedPerformance[String(user.id)]; const selectedProjectId = selectedPerformanceProject[String(user.id)] || ''; const selectedTasks = selectedProjectId ? row.tasks.filter((task) => String(task.projectId) === selectedProjectId) : row.tasks; const selectedInProgress = selectedTasks.filter((task) => task.status === 'IN_PROGRESS' || task.status === 'REVIEW'); const selectedCompleted = selectedTasks.filter((task) => task.status === 'DONE'); const selectedOverdue = selectedTasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED' && (task.overdueDays || 0) > 0); const groups: Array<[string, string, PerformanceTask[]]> = [['assigned', 'Đang mở', selectedTasks.filter(task => task.status !== 'DONE' && task.status !== 'CANCELLED')], ['inprogress', 'Đang làm', selectedInProgress], ['completed', 'Đã hoàn thành', selectedCompleted], ['overdue', 'Quá hạn', selectedOverdue]]; return <React.Fragment key={user.id}><tr {...rowAction(`${isOpen ? "Thu gọn" : "Mở rộng"} hiệu suất ${user.name}`, () => setExpandedPerformance(current => ({ ...current, [String(user.id)]: !current[String(user.id)] })))} className="cursor-pointer focus-visible:outline-blue-500 align-top hover:bg-slate-50/70"><td className="px-5 py-4"><div className="flex items-center gap-2.5"><button type="button" aria-label={`${isOpen ? 'Thu gọn' : 'Mở rộng'} ${user.name}`} onClick={() => setExpandedPerformance((current) => ({ ...current, [String(user.id)]: !current[String(user.id)] }))} className="rounded-lg p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600">{isOpen ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}</button><UserAvatar id={user.id} name={user.full_name || user.name} className="h-8 w-8 bg-blue-100 text-[10px] text-blue-700"/><span><b className="block text-xs text-slate-800">{user.full_name || user.name}</b><span className="text-[10px] text-slate-400">{user.email}</span></span></div></td><td className="px-4 py-4 text-slate-500">{user.role !== 'ADMIN' && (user.departmentName || user.department_name || 'Chưa có phòng ban')}</td><td className="px-4 py-4"><button type="button" onClick={() => setExpandedPerformance((current) => ({ ...current, [String(user.id)]: !current[String(user.id)] }))} className="rounded-full bg-indigo-50 px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100">{row.projects.length} dự án</button></td><td className="px-4 py-4"><div className="flex flex-wrap gap-1.5"><button type="button" title="Công việc chưa hoàn thành" onClick={() => toggleGroup(`${user.id}:assigned`)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-bold text-slate-700"><span aria-hidden="true">◷</span>{activeTasks.length}<span className="font-medium text-slate-500">mở</span></button><button type="button" title="Công việc đang làm" onClick={() => toggleGroup(`${user.id}:inprogress`)} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 font-bold text-blue-700"><span aria-hidden="true">↗</span>{inProgress.length}<span className="font-medium">làm</span></button><button type="button" title="Công việc hoàn thành" onClick={() => toggleGroup(`${user.id}:completed`)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 font-bold text-emerald-700"><span aria-hidden="true">✓</span>{completed.length}<span className="font-medium">xong</span></button><button type="button" title="Công việc quá hạn" onClick={() => toggleGroup(`${user.id}:overdue`)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold ${overdue.length ? 'bg-red-100 text-red-700' : 'bg-slate-50 text-slate-400'}`}><span aria-hidden="true">!</span>{overdue.length}<span className="font-medium">trễ</span></button></div></td><td className="px-4 py-4"><div className="w-36"><div className="mb-1 flex justify-between text-[10px]"><span className="font-semibold text-slate-600">{loadLabels[level]}</span><span className="text-slate-500">{workloadUnits}/{user.capacityUnits ?? '—'}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${level === 'OVER' ? 'bg-red-500' : level === 'NEAR' ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${user.capacityUnits ? Math.min(workloadUnits / user.capacityUnits * 100, 100) : 0}%` }}/></div><span className="text-[9px] text-slate-400">C 4 · TB 2 · T 1 / công việc</span>
        {fullAccountAccess && user.role !== 'ADMIN' && user.capacityUnits != null && (
          <button type="button" aria-label={`Chỉnh giới hạn tải của ${user.name}`}
            onClick={() => openEdit(user)}
            className="mt-1.5 flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100">
            <Edit2 className="h-3 w-3" aria-hidden="true" />Chỉnh giới hạn
          </button>
        )}
      </div></td></tr>{isOpen && <tr className="bg-slate-50/70"><td colSpan={5} className="px-5 pb-4 pt-1"><div className="grid gap-3 lg:grid-cols-2"><div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-xs font-bold text-slate-800">Dự án đang tham gia <span className="ml-1 text-slate-400">({row.projects.length})</span></h3><div className="mt-3 space-y-2">{row.projects.map((project) => <button type="button" key={project.projectId} aria-pressed={selectedProjectId === String(project.projectId)} onClick={() => setSelectedPerformanceProject((current) => ({ ...current, [String(user.id)]: selectedProjectId === String(project.projectId) ? "" : String(project.projectId) }))} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${selectedProjectId === String(project.projectId) ? "border-blue-200 bg-blue-50" : "border-transparent bg-slate-50 hover:border-blue-100 hover:bg-blue-50/50"}`}><div><b className="block text-[11px] text-slate-700">{project.projectName}</b><span className="text-[10px] text-slate-400">{displayLabel(project.projectRole)}</span></div><span className="text-[10px] text-slate-500">{row.tasks.filter((task) => String(task.projectId) === String(project.projectId)).length} công việc</span></button>)}{!row.projects.length && <p className="text-[11px] text-slate-400">Chưa tham gia dự án nào.</p>}</div></div><div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-xs font-bold text-slate-800">Chi tiết nhiệm vụ{selectedProjectId && <span className="ml-1 font-medium text-blue-600">· {row.projects.find(project => String(project.projectId) === selectedProjectId)?.projectName}</span>}</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{groups.map(([key,label,items]) => <div key={key} className="rounded-xl border border-slate-100"><button type="button" onClick={() => toggleGroup(`${user.id}:${key}`)} className="flex w-full items-center justify-between px-3 py-2 text-left"><span className="text-[10px] font-semibold text-slate-600">{label}</span><span className="flex items-center gap-1.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{items.length}</span><ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${expandedTaskGroups[`${user.id}:${key}`] ? 'rotate-180' : ''}`}/></span></button>{expandedTaskGroups[`${user.id}:${key}`] && <div className="max-h-48 space-y-1 overflow-y-auto border-t border-slate-100 p-2">{items.map((task) => <div key={task.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2"><span className="min-w-0"><b className="block truncate text-[10px] text-slate-700">{task.title}</b><span className="text-[9px] text-slate-400">{task.projectName || 'Dự án'}</span></span><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${taskStateClasses(task)}`}>{taskStateLabel(task)}</span></div>)}{!items.length && <p className="px-1 py-2 text-[10px] text-slate-400">Không có công việc trong nhóm này.</p>}</div>}</div>)}</div></div></div></td></tr>}</React.Fragment>;})}{!performanceUsers.length && <tr><td colSpan={5} className="px-5 py-12 text-center text-xs text-slate-400">Chưa có nhân sự.</td></tr>}</tbody></table></div>}</section>{capacityDialog}</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      {sectionTabs}
      <div className={activeSection === 'create' ? 'hidden' : 'flex min-h-0 flex-1 flex-col gap-3'}>
      {staffError && <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{staffError}</div>}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="shrink-0 border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-bold text-slate-800">Danh sách nhân sự</h2></div>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{visibleUsers.length} nhân sự</span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <label className="relative sm:col-span-2 xl:col-span-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onFocus={() => setSearchFocused(true)} onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên nhân viên..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400" />
              {searchFocused && searchSuggestions.length > 0 && <div className="absolute left-0 right-0 top-11 z-20 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{searchSuggestions.map((user) => <button key={user.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSelectedUser(user); setSearchFocused(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-blue-50"><UserAvatar id={user.id} name={user.full_name || user.name} className="h-7 w-7 bg-blue-100 text-[10px] text-blue-700"/><span className="min-w-0"><b className="block truncate text-xs text-slate-700">ID {user.id} · {user.full_name || user.name}</b><span className="block truncate text-[10px] text-slate-400">{user.role !== 'ADMIN' && <>{user.departmentName || user.department_name || 'Chưa có phòng ban'} · </>}{user.email}</span></span></button>)}</div>}
            </label>
            <select aria-label="Lọc phòng ban" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <option value="ALL">Tất cả phòng ban</option>
              {canManageAccounts && <>
                <option value="ASSIGNED">Đã có phòng ban</option>
                <option value="UNASSIGNED">Chưa phân phòng ban</option>
              </>}
              {visibleDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <select aria-label="Lọc vai trò" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <option value="ALL">Tất cả vai trò</option>
              {['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'].map((role) => <option key={role} value={role}>{displayLabel(role)}</option>)}
            </select>
            <label>
              <span className="sr-only">Lọc trạng thái làm việc</span>
              <select aria-label="Lọc trạng thái làm việc" value={workStatusFilter} onChange={(event) => setWorkStatusFilter(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Đã ngừng hoạt động</option>
                <option value="ALL">Tất cả trạng thái</option>
              </select>
            </label>
          </div>
        </div>
        <div className="bounded-list-region">
          <table className="w-full min-w-[1040px] text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Họ và tên</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Phòng ban</th>
                <th className="px-4 py-3 font-semibold">Vai trò</th>
                <th className="px-4 py-3 font-semibold">Trạng thái làm việc</th>
                <th className="px-5 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleUsers.map((user) => {
                return (
                  <tr key={user.id} {...rowAction(`Xem hồ sơ ${user.name}`, () => setSelectedUser(user))} className="cursor-pointer focus-visible:outline-blue-500 transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button type="button" onClick={() => { setSelectedUser(user); }} className="flex items-center gap-2.5 text-left">
                        <UserAvatar id={user.id} name={user.full_name || user.name} className="h-8 w-8 bg-blue-100 text-xs text-blue-700"/>
                        <span className="font-semibold text-slate-800">{user.full_name || user.name}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">{user.email}</td>
                    <td className="px-4 py-3.5 text-slate-600">{user.role !== 'ADMIN' && (user.departmentName || user.department_name || 'Chưa có phòng ban')}</td>
                    <td className="px-4 py-3.5"><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">{displayLabel((user.system_role || user.role))}</span></td>
                    <td className="px-4 py-3.5"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã ngừng hoạt động'}</span></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button type="button" title="Xem chi tiết" aria-label={`Xem ${user.full_name || user.name}`} onClick={() => { setSelectedUser(user); }} className="rounded-lg p-1.5 hover:bg-blue-50"><Eye className="h-3.5 w-3.5 text-blue-600" /></button>
                        {canManageAccounts && (isAdmin() || (isHrHead && user.role !== 'ADMIN') ||
                          (currentUser.role === 'HR' && ['EMPLOYEE', 'MANAGER', 'HR'].includes(user.role) && String(user.id) !== String(currentUser.id) &&
                            !departments.some(d => String(d.manager_id) === String(user.id)))) && <>
                          <button type="button" title="Sửa nhân sự" aria-label={`Sửa ${user.full_name || user.name}`} onClick={() => openEdit(user)} className="rounded-lg p-1.5 hover:bg-blue-50"><Edit2 className="h-3.5 w-3.5 text-blue-600" /></button>
                        </>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!visibleUsers.length && <tr><td colSpan={6} className="px-5 py-14 text-center text-slate-400"><Users className="mx-auto mb-2 h-7 w-7" />Không tìm thấy nhân sự phù hợp.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {selectedUser && <StaffProfileDialog selectedUser={selectedUser} departments={departments} onClose={() => setSelectedUser(null)} />}
      </div>

      {(isFormOpen || (activeSection === 'create' && canManageAccounts)) && (
        <div className={activeSection === 'create' ? 'min-h-0 overflow-y-auto rounded-3xl border border-slate-100 bg-white p-5 shadow-sm' : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4'} onMouseDown={() => {
          if (activeSection !== 'create') setIsFormOpen(false);
        }}>
          <form ref={accountDialogRef} role={activeSection === "create" ? undefined : "dialog"} aria-modal={activeSection === "create" ? undefined : true} aria-label="Thông tin nhân sự" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()} className={`w-full ${activeSection === 'create' ? 'space-y-4' : 'popup-panel max-w-lg gap-4 rounded-3xl bg-white p-5 shadow-xl'}`}>
            <h3 className="text-sm font-bold text-slate-800">{editingUser ? 'Cập nhật nhân sự' : 'Thêm nhân sự mới'}</h3>
            {staffError && <p role="alert" className="text-xs text-red-700">{staffError}</p>}
            <div className="popup-body grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-xs text-slate-500">Họ tên<input readOnly={transferOnly} required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>
              <label className="text-xs text-slate-500">Email<input readOnly={transferOnly} required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>
              {!editingUser && <label className="text-xs text-slate-500">Mật khẩu<input required minLength={6} type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>}
              {!adminAccount && <label className="text-xs text-slate-500">Phòng ban
                <select disabled={!departmentAccess || editingHead || (!!editingUser && (!canManagePermissions || !!transferBlock))}
                  value={form.departmentId} onChange={(event) => changeDepartment(event.target.value)}
                  className="mt-1 w-full px-3 py-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-500">
                  <option value="">Không có phòng ban</option>
                  {visibleDepartments.filter(d => String(d.id) !== hrId || inHr || fullAccountAccess || editingUser?.role === 'EMPLOYEE')
                    .map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
                </select>
              </label>}
              {transferOnly && <p className="col-span-full text-xs text-amber-700">Chọn phòng ban khác hoặc bỏ phân công để chuyển tài khoản HR về Nhân viên.</p>}
              {editingUser?.role === 'EMPLOYEE' && inHr && <p className="col-span-full text-xs text-amber-700">Khi lưu, nhân viên sẽ được cấp quyền HR, gồm quyền phân vai trò và khóa, mở khóa tài khoản nhân viên và quản lý.</p>}
              {editingUser && !adminAccount && canManagePermissions && (editingHead || transferBlock) && <p className="col-span-full text-xs text-amber-700">{editingHead ? 'Cần miễn nhiệm trưởng phòng trước khi điều chuyển.' : transferBlock}</p>}
              {capacityField}
              <label className="text-xs text-slate-500 md:col-span-2">Vai trò hệ thống<select disabled={!departmentAccess || editingHead || (!fullAccountAccess && !editingUser) || leavingHr || (inHr && form.systemRole === 'HR')} value={form.systemRole} onChange={(event) => setForm({ ...form, systemRole: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-500">{(!inHr || form.systemRole === 'EMPLOYEE') && <option value="EMPLOYEE">Nhân viên</option>}{(fullAccountAccess || editingUser) && (!inHr || form.systemRole === 'MANAGER') && <option value="MANAGER">Quản lý</option>}{(inHr || form.systemRole === 'HR') && <option value="HR">Nhân sự (HR)</option>}{editingUser?.role === 'ADMIN' && <option value="ADMIN">Admin</option>}</select></label>
              <label className="text-xs text-slate-500 md:col-span-2">Trạng thái<select disabled={editingHead || (!fullAccountAccess && (!editingUser || !['EMPLOYEE', 'MANAGER'].includes(editingUser.role)))} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl"><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Đã ngừng hoạt động</option></select></label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => {
              if (editingUser) setIsFormOpen(false);
              else setActiveSection('staff');
            }} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold">Hủy</button><button type="submit" disabled={staffSaving} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold">Lưu</button></div>
          </form>
        </div>
      )}
    </div>
  );
};
