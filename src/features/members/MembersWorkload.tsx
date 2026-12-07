import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BriefcaseBusiness, CalendarClock, ChevronDown, ChevronRight, Edit2, Eye, FileText, LoaderCircle, Plus, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { departmentApi } from '../../services/api/department.api';
import { userApi } from '../../services/api/user.api';
import { projectApi } from '../../services/api/project.api';
import { taskApi } from '../../services/api/task.api';
import { ProjectMember, projectMemberApi } from '../../services/api/project-member.api';
import { employeeProfileApi, EmployeeProfile, CvExtraction } from '../../services/api/employee-profile.api';
import { Department, User } from '../../types';
import { useAuthStore } from '../../store/auth.store';
import { useFilterStore } from '../../store/filter.store';
import { PermissionManagement } from '../permissions/PermissionManagement';
import { ProfileApprovalBoard } from './ProfileApprovalBoard';

type EmployeeProject = ProjectMember & { projectName: string };
type PerformanceTask = import('../../types').Task;
type EmployeePerformance = { projects: ProjectMember[]; tasks: PerformanceTask[] };

const formatProfileValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'Chưa có dữ liệu';
  if (Array.isArray(value)) {
    if (!value.length) return 'Chưa có dữ liệu';
    return value.map((item) => formatProfileValue(item)).join(' · ');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}: ${formatProfileValue(item)}`)
      .join(', ');
  }
  return String(value);
};

const formatJsonKey = (key: string) => key
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/^./, (character) => character.toUpperCase());

const noteLabels: Record<string, string> = {
  additionalInfo: 'Thông tin khác', careerObjective: 'Mục tiêu nghề nghiệp',
  professionalSummary: 'Tóm tắt nghề nghiệp', workExperience: 'Kinh nghiệm làm việc',
  experienceYears: 'Số năm kinh nghiệm', cvProjects: 'Dự án đã thực hiện',
  hobbies: 'Sở thích', company: 'Công ty', position: 'Vị trí',
  startDate: 'Bắt đầu', endDate: 'Kết thúc', description: 'Mô tả',
  title: 'Tên dự án', technologies: 'Công nghệ', url: 'Liên kết',
};
const noteLabel = (key: string) => noteLabels[key] || formatJsonKey(key);
const hasNoteValue = (value: unknown): boolean => value !== null && value !== undefined
  && value !== '' && !(Array.isArray(value) && value.length === 0);

const renderNoteValue = (value: unknown): React.ReactNode => {
  if (Array.isArray(value)) return <div className="space-y-2">{value.map((item, index) =>
    <div key={index} className="rounded-xl border border-slate-200 bg-white p-3">{renderNoteValue(item)}</div>
  )}</div>;
  if (value && typeof value === 'object') return <div className="grid gap-3 sm:grid-cols-2">{Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => hasNoteValue(item))
    .map(([key, item]) => <div key={key} className={key === 'description' ? 'sm:col-span-2' : ''}>
      <div className="text-[10px] font-medium text-slate-400">{noteLabel(key)}</div>
      <div className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-5 text-slate-700">{renderNoteValue(item)}</div>
    </div>)}</div>;
  return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
};

const normalizeSearch = (value: string) => value.toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const profileMatch = (profileText: string, query: string): string => {
  try {
    const term = normalizeSearch(query);
    const visit = (value: unknown): string => {
      if (Array.isArray(value)) { for (const item of value) { const result = visit(item); if (result) return result; } return ''; }
      if (value && typeof value === 'object') { const values = Object.values(value as Record<string, unknown>).filter((item) => item !== null && typeof item !== 'object').map(String); if (term && normalizeSearch(values.join(' ')).includes(term)) return values.join(' · '); for (const item of Object.values(value as Record<string, unknown>)) { const result = visit(item); if (result) return result; } }
      return '';
    };
    return visit(JSON.parse(profileText));
  } catch { return ''; }
};

const emptyForm = {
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
    avatarUrl: existing?.avatarUrl ?? null,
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
  const { canManageStaff, isAdmin, currentUser, setAdminArea, setActiveTab } = useAuthStore();
  const canReviewProfiles = isAdmin() || currentUser.role === 'HR';
  const canManageAccounts = canManageStaff() && currentUser.role !== 'MANAGER';
  const canManagePermissions = isAdmin() || currentUser.role === 'HR';
  const setFilter = useFilterStore((state) => state.setFilter);
  const [activeSection, setActiveSection] = useState<'staff' | 'create' | 'performance' | 'permissions' | 'approvals'>('staff');
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const visibleDepartments = currentUser.role === 'MANAGER'
    ? departments.filter((department) => String(department.id) === String(currentUser.departmentId ?? currentUser.department_id))
    : departments;
  const [search, setSearch] = useState('');
  const [profileSearchText, setProfileSearchText] = useState<Record<string, string>>({});
  const [searchFocused, setSearchFocused] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [workStatusFilter, setWorkStatusFilter] = useState('ACTIVE');
  const [detailTab, setDetailTab] = useState<'profile' | 'attendance' | 'projects' | 'payroll'>('profile');
  const [employeeProjects, setEmployeeProjects] = useState<EmployeeProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedEmployeeProfile, setSelectedEmployeeProfile] = useState<EmployeeProfile | null>(null);
  const [isProfileEditing, setIsProfileEditing] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ phone: '', dateOfBirth: '', gender: '', address: '', cccd: '', skills: '[]', educations: '[]', certifications: '[]', languages: '[]', notes: '{}' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState('');
  const [cvIdentity, setCvIdentity] = useState<CvExtraction | null>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);
  const [staffError, setStaffError] = useState('');
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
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
    const profileEntries = await Promise.all(scopedUsers.map(async (user) => { try { const response = await employeeProfileApi.getByUserId(user.id); const profile = response.profile || {}; return [String(user.id), JSON.stringify({ skills: profile.skills || [], educations: profile.educations || [], certifications: profile.certifications || [], languages: profile.languages || [], notes: profile.notes || {} })] as const; } catch { return [String(user.id), ''] as const; } }));
    setProfileSearchText(Object.fromEntries(profileEntries));
  };

  useEffect(() => { loadData().catch(() => undefined); }, []);

  useEffect(() => {
    if (!(isAdmin() || currentUser.role === 'MANAGER') || activeSection !== 'performance') return;
    let active = true;
    setPerformanceLoading(true);
    setPerformanceError('');
    Promise.all([
      projectApi.getProjects(),
      currentUser.role === 'MANAGER' ? taskApi.getDepartmentTasks() : taskApi.getTasks(),
    ]).then(async ([projects, tasks]) => {
      const memberLists = currentUser.role === 'MANAGER'
        ? [await projectMemberApi.getDepartmentMemberships()]
        : await Promise.all(projects.map((project) => projectMemberApi.getMembers(project.id)));
      if (!active) return;
      const byUser: Record<string, EmployeePerformance> = {};
      users.forEach((user) => { byUser[String(user.id)] = { projects: [], tasks: [] }; });
      memberLists.forEach((members, index) => members.forEach((member) => {
        const key = String(member.userId);
        if (byUser[key]) byUser[key].projects.push({ ...member, projectName: ('projectName' in member ? member.projectName : projects[index]?.name) || `Dự án ${member.projectId}` } as ProjectMember);
      }));
      tasks.forEach((task) => {
        const key = String(task.assigneeId ?? '');
        if (byUser[key]) byUser[key].tasks.push(task);
      });
      setPerformance(byUser);
    }).catch((error) => {
      if (active) setPerformanceError(error instanceof Error ? error.message : 'Không tải được dữ liệu theo dõi hiệu suất.');
    }).finally(() => { if (active) setPerformanceLoading(false); });
    return () => { active = false; };
  }, [activeSection, currentUser.role, users]);

  useEffect(() => {
    if (!selectedUser || detailTab !== 'projects' || currentUser.role === 'HR') return;
    let active = true;
    setEmployeeProjects([]);
    setProjectsError('');
    setProjectsLoading(true);
    projectApi.getProjects()
      .then(async (projects) => {
        if (currentUser.role === 'MANAGER') {
          const memberships = await projectMemberApi.getDepartmentMemberships();
          if (active) setEmployeeProjects(memberships.filter((member) => String(member.userId) === String(selectedUser.id)));
          return;
        }
        const memberships = await Promise.all(projects.map((project) => projectMemberApi.getMembers(project.id)));
        if (active) {
          setEmployeeProjects(memberships.flatMap((projectMembers, index) => projectMembers
            .filter((member) => String(member.userId) === String(selectedUser.id))
            .map((member) => ({ ...member, projectName: projects[index].name }))));
        }
      })
      .catch((error) => {
        if (active) setProjectsError(error instanceof Error ? error.message : 'Không thể tải dự án tham gia.');
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => { active = false; };
  }, [selectedUser?.id, detailTab, currentUser.role]);

  useEffect(() => {
    if (!selectedUser) {
      setSelectedEmployeeProfile(null);
      setCvIdentity(null);
      setCvError('');
      return;
    }
    let active = true;
    setCvIdentity(null);
    setCvError('');
    setIsProfileEditing(false);
    setSelectedEmployeeProfile(null);
    employeeProfileApi.getByUserId(selectedUser.id)
      .then((profile) => { if (active) { setSelectedEmployeeProfile(profile); setIsProfileEditing(false); setProfileDraft({ phone: profile.profile?.phone || '', dateOfBirth: profile.profile?.dateOfBirth || '', gender: profile.profile?.gender || '', address: profile.profile?.address || '', cccd: profile.profile?.cccd || '', skills: JSON.stringify(profile.profile?.skills || [], null, 2), educations: JSON.stringify(profile.profile?.educations || [], null, 2), certifications: JSON.stringify(profile.profile?.certifications || [], null, 2), languages: JSON.stringify(profile.profile?.languages || [], null, 2), notes: JSON.stringify(profile.profile?.notes || {}, null, 2) }); } })
      .catch(() => { if (active) setSelectedEmployeeProfile(null); });
    return () => { active = false; };
  }, [selectedUser?.id]);

  const saveEmployeeProfile = async () => {
    if (!selectedUser) return;
    try {
      setProfileSaving(true); setProfileError('');
      const parseJson = (value: string, fallback: unknown) => { try { return JSON.parse(value); } catch { return fallback; } };
      const updated = await employeeProfileApi.updateByUserId(selectedUser.id, { avatarUrl: selectedEmployeeProfile?.profile?.avatarUrl || null, phone: profileDraft.phone || null, dateOfBirth: profileDraft.dateOfBirth || null, gender: profileDraft.gender || null, address: profileDraft.address || null, cccd: profileDraft.cccd || null, departmentBusiness: selectedEmployeeProfile?.profile?.departmentBusiness || null, skills: parseJson(profileDraft.skills, []), educations: parseJson(profileDraft.educations, []), certifications: parseJson(profileDraft.certifications, []), languages: parseJson(profileDraft.languages, []), notes: parseJson(profileDraft.notes, {}) });
      setSelectedEmployeeProfile(updated); setIsProfileEditing(false); setCvIdentity(null);
    } catch (error) { setProfileError(error instanceof Error ? error.message : 'Không thể lưu hồ sơ.'); } finally { setProfileSaving(false); }
  };

  const importCvToDraft = async (file?: File) => {
    if (!file) return;
    setCvBusy(true); setCvError(''); setProfileError(''); setCvIdentity(null);
    try {
      const result = await employeeProfileApi.extractCv(file);
      const existingNotes = (() => { try { return JSON.parse(profileDraft.notes) || {}; } catch { return {}; } })();
      const compact = (value: unknown) => value == null ? '' : String(value);
      setProfileDraft((current) => ({
        ...current,
        phone: compact(result.phone) || current.phone,
        dateOfBirth: compact(result.dateOfBirth) || current.dateOfBirth,
        gender: compact(result.gender) || current.gender,
        address: compact(result.address) || current.address,
        cccd: compact(result.cccd) || current.cccd,
        skills: result.skills?.length ? JSON.stringify(result.skills, null, 2) : current.skills,
        educations: result.educations?.length ? JSON.stringify(result.educations, null, 2) : current.educations,
        certifications: result.certifications?.length ? JSON.stringify(result.certifications, null, 2) : current.certifications,
        languages: result.languages?.length ? JSON.stringify(result.languages, null, 2) : current.languages,
        notes: JSON.stringify({
          ...existingNotes,
          ...(result.professionalSummary ? { professionalSummary: result.professionalSummary } : {}),
          ...(result.experienceYears != null ? { experienceYears: result.experienceYears } : {}),
          ...(result.workExperience?.length ? { workExperience: result.workExperience } : {}),
          ...(result.projects?.length ? { cvProjects: result.projects } : {}),
          ...(result.notes || {}),
        }, null, 2),
      }));
      setCvIdentity(result);
      setIsProfileEditing(true);
    } catch (error) {
      setCvError(error instanceof Error ? error.message : 'Không thể số hóa CV.');
    } finally {
      setCvBusy(false);
      if (cvInputRef.current) cvInputRef.current.value = '';
    }
  };

  const draftArray = (field: 'skills' | 'educations' | 'certifications' | 'languages'): Array<Record<string, string>> => {
    try { const value = JSON.parse(profileDraft[field]); return Array.isArray(value) ? value : []; } catch { return []; }
  };
  const updateDraftArray = (field: 'skills' | 'educations' | 'certifications' | 'languages', items: Array<Record<string, string>>) => setProfileDraft((current) => ({ ...current, [field]: JSON.stringify(items) }));
  const readProfileNotes = (): Record<string, unknown> => { try { const value = JSON.parse(profileDraft.notes); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };
  const updateProfileNote = (key: string, value: unknown) => setProfileDraft((current) => { let notes: Record<string, unknown> = {}; try { notes = JSON.parse(current.notes) || {}; } catch {} return { ...current, notes: JSON.stringify({ ...notes, [key]: value }) }; });
  const noteRecords = (key: string): Array<Record<string, unknown>> => { const value = readProfileNotes()[key]; return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item)) : []; };
  const updateNoteRecord = (key: string, index: number, field: string, value: string) => { const items = noteRecords(key); updateProfileNote(key, items.map((item, row) => row === index ? { ...item, [field]: value } : item)); };
  const renderNoteRecords = (key: string, label: string, fields: string[]) => {
    const items = noteRecords(key);
    return <div className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-700">{label}</span><button type="button" onClick={() => updateProfileNote(key, [...items, {}])} className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-600">+ Thêm</button></div>{items.length === 0 && <p className="mt-2 text-[10px] text-slate-400">CV không có dữ liệu mục này.</p>}<div className="mt-2 space-y-2">{items.map((item, index) => <div key={index} className="rounded-lg bg-slate-50 p-2"><div className="grid gap-2 sm:grid-cols-2">{fields.map((field) => <label key={field} className="text-[10px] text-slate-500">{formatJsonKey(field)}{field === 'description' ? <textarea value={String(item[field] ?? '')} onChange={(event) => updateNoteRecord(key, index, field, event.target.value)} className="mt-1 min-h-16 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px]" /> : <input value={String(item[field] ?? '')} onChange={(event) => updateNoteRecord(key, index, field, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px]" />}</label>)}</div><button type="button" onClick={() => updateProfileNote(key, items.filter((_, row) => row !== index))} className="mt-2 text-[10px] font-semibold text-red-500">Xóa mục này</button></div>)}</div></div>;
  };

  const openCreate = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setActiveSection('create');
  };

  const openEdit = (user: User) => {
    setEditingUser(user);
    setForm({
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

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    let savedUserId = editingUser?.id;
    setStaffError('');
    try {
      if (editingUser) {
        await userApi.updateUser(editingUser.id, {
          fullName: form.fullName,
          email: form.email,
          departmentId: form.departmentId ? Number(form.departmentId) : undefined,
          systemRole: form.systemRole,
          status: form.status,
        });
      } else {
        const createdUser = await userApi.createUser({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          departmentId: form.departmentId ? Number(form.departmentId) : undefined,
          systemRole: form.systemRole,
          status: form.status,
        });
        savedUserId = createdUser.id;
      }
      if (savedUserId !== undefined) await persistEmployeeProfile(savedUserId, form);
      setIsFormOpen(false);
      await loadData();
      if (!editingUser) setActiveSection('staff');
    } catch (error) {
      setStaffError(error instanceof Error ? error.message : 'Không thể lưu thông tin nhân sự. Vui lòng thử lại.');
    }
  };

  const deleteUser = async (user: User) => {
    if (!window.confirm(`Ngừng hoạt động tài khoản của "${user.full_name || user.name}"? Tài khoản sẽ không còn hiển thị trong danh sách nhân sự.`)) return;
    setStaffError('');
    setDeletingUserId(String(user.id));
    try {
      await userApi.deleteUser(user.id);
      setUsers((currentUsers) => currentUsers.filter((currentUser) => String(currentUser.id) !== String(user.id)));
      if (String(selectedUser?.id) === String(user.id)) setSelectedUser(null);
    } catch (error) {
      setStaffError(error instanceof Error ? error.message : 'Không thể ngừng hoạt động nhân sự. Vui lòng thử lại.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const visibleUsers = useMemo(() => users.filter((user) => workStatusFilter === 'ALL' || user.status === workStatusFilter).filter((user) => {
    const term = normalizeSearch(search);
    const matchesSearch = !term || normalizeSearch(`${user.full_name || user.name} ${user.email} ${user.departmentName || user.department_name || ''} ${user.specialization || ''} ${(user.skills || []).join(' ')}`).includes(term) || !!profileMatch(profileSearchText[String(user.id)] || '', search);
    const matchesDepartment = departmentFilter === 'ALL' || String(user.departmentId || user.department_id) === departmentFilter;
    const matchesRole = roleFilter === 'ALL' || (user.system_role || user.role) === roleFilter;
    const matchesWorkStatus = workStatusFilter === 'ALL' || user.status === workStatusFilter;
    return matchesSearch && matchesDepartment && matchesRole && matchesWorkStatus;
  }), [users, search, departmentFilter, roleFilter, workStatusFilter, profileSearchText]);

  const searchSuggestions = useMemo(() => search.trim() ? visibleUsers.slice(0, 6).map((user) => ({ user, matchedProfile: profileMatch(profileSearchText[String(user.id)] || '', search) })) : [], [search, visibleUsers, profileSearchText]);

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
      {(isAdmin() || currentUser.role === 'MANAGER') && <button type="button" role="tab" aria-selected={activeSection === 'performance'} onClick={() => setActiveSection('performance')} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'performance' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Theo dõi hiệu suất</button>}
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

  if (activeSection === 'permissions' && canManagePermissions) {
    return (
      <div className="space-y-4">
        {sectionTabs}
        <PermissionManagement />
      </div>
    );
  }

  if (activeSection === 'approvals' && canReviewProfiles) return <div className="space-y-4">{sectionTabs}<ProfileApprovalBoard /></div>;

  if (activeSection === 'performance' && (isAdmin() || currentUser.role === 'MANAGER')) {
    const toggleGroup = (key: string) => setExpandedTaskGroups((current) => ({ ...current, [key]: !current[key] }));
    const performanceProjects = Array.from(new Map(Object.values(performance).flatMap((row) => row.projects.map((project) => [String(project.projectId), { id: project.projectId, name: (project as ProjectMember & { projectName?: string }).projectName || `Dự án ${project.projectId}` }] as const))).values());
    const performanceUsers = users.filter((user) => {
      const nameMatches = !performanceNameFilter.trim() || normalizeSearch(user.full_name || user.name).includes(normalizeSearch(performanceNameFilter));
      const departmentMatches = performanceDepartmentFilter === 'ALL' || String(user.departmentId ?? user.department_id) === performanceDepartmentFilter;
      const projectMatches = performanceProjectFilter === 'ALL' || (performance[String(user.id)]?.projects || []).some((project) => String(project.projectId) === performanceProjectFilter);
      const activeTasks = (performance[String(user.id)]?.tasks || []).filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED');
      const load = activeTasks.reduce((sum, task) => sum + (task.workload === 'HIGH' ? 4 : task.workload === 'LOW' ? 1 : 2), 0);
      const loadStatus = load === 0 ? 'FREE' : load <= 4 ? 'STABLE' : load <= 8 ? 'NEAR' : 'OVER';
      const loadMatches = performanceLoadFilter === 'ALL' || loadStatus === performanceLoadFilter;
      return nameMatches && departmentMatches && projectMatches && loadMatches;
    });
    const taskStateLabel = (task: PerformanceTask) => task.status === 'DONE' ? 'Đã hoàn thành' : task.status === 'IN_PROGRESS' || task.status === 'REVIEW' ? 'Đang làm' : 'Đã giao';
    const taskStateClasses = (task: PerformanceTask) => task.status === 'DONE' ? 'bg-emerald-50 text-emerald-700' : task.status === 'IN_PROGRESS' || task.status === 'REVIEW' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600';
    return <div className="space-y-4">{sectionTabs}<section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-800">Theo dõi hiệu suất</h2></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{performanceUsers.length} / {users.length} nhân sự</span></div><div className="grid grid-cols-1 gap-2 border-b border-slate-100 px-5 py-3 sm:grid-cols-2 xl:grid-cols-4"><label className="relative"><Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400"/><input value={performanceNameFilter} onChange={(event) => setPerformanceNameFilter(event.target.value)} placeholder="Tìm theo tên nhân viên..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs"/></label><select aria-label="Lọc theo phòng ban" value={performanceDepartmentFilter} onChange={(event) => setPerformanceDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Tất cả phòng ban</option>{visibleDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select><select aria-label="Lọc theo dự án" value={performanceProjectFilter} onChange={(event) => setPerformanceProjectFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Tất cả dự án</option>{performanceProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><select aria-label="Lọc theo độ tải" value={performanceLoadFilter} onChange={(event) => setPerformanceLoadFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><option value="ALL">Mọi mức tải</option><option value="FREE">Rảnh</option><option value="STABLE">Ổn định</option><option value="NEAR">Gần ngưỡng</option><option value="OVER">Quá tải</option></select></div>{performanceError && <div role="alert" className="m-4 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{performanceError}</div>}{performanceLoading ? <div className="py-16 text-center text-xs text-slate-400"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin"/>Đang tải dữ liệu từ hệ thống...</div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-5 py-3 font-semibold">Nhân viên</th><th className="px-4 py-3 font-semibold">Phòng ban</th><th className="px-4 py-3 font-semibold">Dự án tham gia</th><th className="px-4 py-3 font-semibold">Task được giao</th><th className="px-4 py-3 font-semibold">Độ tải nhân viên</th></tr></thead><tbody className="divide-y divide-slate-100">{performanceUsers.map((user) => { const row = performance[String(user.id)] || { projects: [], tasks: [] }; const activeTasks = row.tasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED'); const inProgress = row.tasks.filter((task) => task.status === 'IN_PROGRESS' || task.status === 'REVIEW'); const completed = row.tasks.filter((task) => task.status === 'DONE'); const overdue = row.tasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED' && (task.overdueDays || 0) > 0); const workloadUnits = activeTasks.reduce((sum, task) => sum + (task.workload === 'HIGH' ? 4 : task.workload === 'LOW' ? 1 : 2), 0); const isOpen = !!expandedPerformance[String(user.id)]; const selectedProjectId = selectedPerformanceProject[String(user.id)] || ''; const selectedTasks = selectedProjectId ? row.tasks.filter((task) => String(task.projectId) === selectedProjectId) : row.tasks; const selectedInProgress = selectedTasks.filter((task) => task.status === 'IN_PROGRESS' || task.status === 'REVIEW'); const selectedCompleted = selectedTasks.filter((task) => task.status === 'DONE'); const selectedOverdue = selectedTasks.filter((task) => task.status !== 'DONE' && task.status !== 'CANCELLED' && (task.overdueDays || 0) > 0); const groups: Array<[string, string, PerformanceTask[]]> = [['assigned', 'Đã giao', selectedTasks], ['inprogress', 'Đang làm', selectedInProgress], ['completed', 'Đã hoàn thành', selectedCompleted], ['overdue', 'Quá hạn', selectedOverdue]]; return <React.Fragment key={user.id}><tr className="align-top hover:bg-slate-50/70"><td className="px-5 py-4"><div className="flex items-center gap-2.5"><button type="button" aria-label={`${isOpen ? 'Thu gọn' : 'Mở rộng'} ${user.name}`} onClick={() => setExpandedPerformance((current) => ({ ...current, [String(user.id)]: !current[String(user.id)] }))} className="rounded-lg p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600">{isOpen ? <ChevronDown className="h-4 w-4"/> : <ChevronRight className="h-4 w-4"/>}</button><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">{(user.full_name || user.name || '?').charAt(0)}</span><span><b className="block text-xs text-slate-800">{user.full_name || user.name}</b><span className="text-[10px] text-slate-400">{user.email}</span></span></div></td><td className="px-4 py-4 text-slate-500">{user.departmentName || user.department_name || 'Chưa có phòng ban'}</td><td className="px-4 py-4"><button type="button" onClick={() => setExpandedPerformance((current) => ({ ...current, [String(user.id)]: !current[String(user.id)] }))} className="rounded-full bg-indigo-50 px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100">{row.projects.length} dự án</button></td><td className="px-4 py-4"><div className="flex flex-wrap gap-1.5"><button type="button" title="Task chưa hoàn thành" onClick={() => toggleGroup(`${user.id}:assigned`)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-bold text-slate-700"><span aria-hidden="true">◷</span>{activeTasks.length}<span className="font-medium text-slate-500">mở</span></button><button type="button" title="Task đang làm" onClick={() => toggleGroup(`${user.id}:inprogress`)} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 font-bold text-blue-700"><span aria-hidden="true">↗</span>{inProgress.length}<span className="font-medium">làm</span></button><button type="button" title="Task hoàn thành" onClick={() => toggleGroup(`${user.id}:completed`)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 font-bold text-emerald-700"><span aria-hidden="true">✓</span>{completed.length}<span className="font-medium">xong</span></button><button type="button" title="Task quá hạn" onClick={() => toggleGroup(`${user.id}:overdue`)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold ${overdue.length ? 'bg-red-100 text-red-700' : 'bg-slate-50 text-slate-400'}`}><span aria-hidden="true">!</span>{overdue.length}<span className="font-medium">trễ</span></button></div></td><td className="px-4 py-4"><div className="w-36"><div className="mb-1 flex justify-between text-[10px]"><span className="font-semibold text-slate-600">{workloadUnits <= 8 ? (workloadUnits === 0 ? 'Rảnh' : workloadUnits <= 4 ? 'Ổn định' : 'Gần ngưỡng') : 'Quá tải'}</span><span className="text-slate-500">{workloadUnits}/8</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${workloadUnits > 8 ? 'bg-red-500' : workloadUnits > 4 ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${Math.min(workloadUnits / 8 * 100, 100)}%` }}/></div><span className="text-[9px] text-slate-400">C 4 · TB 2 · T 1 / task</span></div></td></tr>{isOpen && <tr className="bg-slate-50/70"><td colSpan={5} className="px-5 pb-4 pt-1"><div className="grid gap-3 lg:grid-cols-2"><div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-xs font-bold text-slate-800">Dự án đang tham gia <span className="ml-1 text-slate-400">({row.projects.length})</span></h3><div className="mt-3 space-y-2">{row.projects.map((project) => <button type="button" key={project.projectId} aria-pressed={selectedProjectId === String(project.projectId)} onClick={() => setSelectedPerformanceProject((current) => ({ ...current, [String(user.id)]: selectedProjectId === String(project.projectId) ? "" : String(project.projectId) }))} className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${selectedProjectId === String(project.projectId) ? "border-blue-200 bg-blue-50" : "border-transparent bg-slate-50 hover:border-blue-100 hover:bg-blue-50/50"}`}><div><b className="block text-[11px] text-slate-700">{(project as ProjectMember & {projectName?: string}).projectName}</b><span className="text-[10px] text-slate-400">{project.projectRole.replace(/_/g, ' ')}</span></div><span className="text-[10px] text-slate-500">{row.tasks.filter((task) => String(task.projectId) === String(project.projectId)).length} task</span></button>)}{!row.projects.length && <p className="text-[11px] text-slate-400">Chưa tham gia dự án nào.</p>}</div></div><div className="rounded-2xl border border-slate-100 bg-white p-4"><h3 className="text-xs font-bold text-slate-800">Chi tiết nhiệm vụ{selectedProjectId && <span className="ml-1 font-medium text-blue-600">· {(row.projects.find((project) => String(project.projectId) === selectedProjectId) as (ProjectMember & { projectName?: string }) | undefined)?.projectName}</span>}</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{groups.map(([key,label,items]) => <div key={key} className="rounded-xl border border-slate-100"><button type="button" onClick={() => toggleGroup(`${user.id}:${key}`)} className="flex w-full items-center justify-between px-3 py-2 text-left"><span className="text-[10px] font-semibold text-slate-600">{label}</span><span className="flex items-center gap-1.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{items.length}</span><ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition ${expandedTaskGroups[`${user.id}:${key}`] ? 'rotate-180' : ''}`}/></span></button>{expandedTaskGroups[`${user.id}:${key}`] && <div className="max-h-48 space-y-1 overflow-y-auto border-t border-slate-100 p-2">{items.map((task) => <div key={task.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2"><span className="min-w-0"><b className="block truncate text-[10px] text-slate-700">{task.title}</b><span className="text-[9px] text-slate-400">{task.projectName || 'Dự án'}</span></span><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${taskStateClasses(task)}`}>{taskStateLabel(task)}</span></div>)}{!items.length && <p className="px-1 py-2 text-[10px] text-slate-400">Không có task trong nhóm này.</p>}</div>}</div>)}</div></div></div></td></tr>}</React.Fragment>;})}{!performanceUsers.length && <tr><td colSpan={5} className="px-5 py-12 text-center text-xs text-slate-400">Chưa có nhân sự.</td></tr>}</tbody></table></div>}</section></div>;
  }

  return (
    <div className="space-y-4">
      {sectionTabs}
      <div className={activeSection === 'create' ? 'hidden' : 'contents'}>
      {staffError && <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{staffError}</div>}
      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-sm font-bold text-slate-800">Danh sách nhân viên</h2></div>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{visibleUsers.length} nhân sự</span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <label className="relative sm:col-span-2 xl:col-span-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onFocus={() => setSearchFocused(true)} onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên hoặc thông tin hồ sơ..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400" />
              {searchFocused && searchSuggestions.length > 0 && <div className="absolute left-0 right-0 top-11 z-20 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{searchSuggestions.map(({ user, matchedProfile }) => <button key={user.id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSelectedUser(user); setDetailTab('profile'); setSearchFocused(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-blue-50"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">{(user.full_name || user.name || '?').charAt(0)}</span><span className="min-w-0"><b className="block truncate text-xs text-slate-700">ID {user.id} · {user.full_name || user.name}</b><span className="block truncate text-[10px] text-slate-400">{matchedProfile ? `🔎 ${matchedProfile}` : `${user.departmentName || user.department_name || 'Chưa có phòng ban'} · ${user.email}`}</span></span></button>)}</div>}
            </label>
            <select aria-label="Lọc phòng ban" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <option value="ALL">Tất cả phòng ban</option>
              {visibleDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <select aria-label="Lọc vai trò" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <option value="ALL">Tất cả vai trò</option>
              {['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'].map((role) => <option key={role} value={role}>{role === 'HR' ? 'Quản lý nhân sự (HR)' : role.replace(/_/g, ' ')}</option>)}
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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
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
                  <tr key={user.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button type="button" onClick={() => { setSelectedUser(user); setDetailTab('profile'); }} className="flex items-center gap-2.5 text-left">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">{(user.full_name || user.name || '?').charAt(0)}</span>
                        <span className="font-semibold text-slate-800">{user.full_name || user.name}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">{user.email}</td>
                    <td className="px-4 py-3.5 text-slate-600">{user.departmentName || user.department_name || 'Chưa có phòng ban'}</td>
                    <td className="px-4 py-3.5"><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">{(user.system_role || user.role).replace(/_/g, ' ')}</span></td>
                    <td className="px-4 py-3.5"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã ngừng hoạt động'}</span></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button type="button" title="Xem chi tiết" aria-label={`Xem ${user.full_name || user.name}`} onClick={() => { setSelectedUser(user); setDetailTab('profile'); }} className="rounded-lg p-1.5 hover:bg-blue-50"><Eye className="h-3.5 w-3.5 text-blue-600" /></button>
                        {canManageAccounts && (isAdmin() || (user.system_role || user.role) !== 'ADMIN') && <>
                          <button type="button" title="Sửa nhân sự" aria-label={`Sửa ${user.full_name || user.name}`} onClick={() => openEdit(user)} className="rounded-lg p-1.5 hover:bg-blue-50"><Edit2 className="h-3.5 w-3.5 text-blue-600" /></button>
                          <button type="button" title={deletingUserId === String(user.id) ? 'Đang ngừng hoạt động' : 'Ngừng hoạt động'} aria-label={`Ngừng hoạt động ${user.full_name || user.name}`} disabled={deletingUserId === String(user.id)} onClick={() => deleteUser(user)} className="rounded-lg p-1.5 hover:bg-red-50 disabled:cursor-wait disabled:opacity-50">{deletingUserId === String(user.id) ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-red-500" /> : <Trash2 className="h-3.5 w-3.5 text-red-500" />}</button>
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

      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={() => setSelectedUser(null)}>
          <div onMouseDown={(event) => event.stopPropagation()} className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-lg font-bold text-blue-700">{(selectedUser.full_name || selectedUser.name || '?').charAt(0)}</div>
                <div><h3 className="text-base font-bold text-slate-800">{selectedUser.full_name || selectedUser.name}</h3><p className="mt-1 text-xs text-slate-400">{selectedUser.email}</p></div>
              </div>
              <button type="button" aria-label="Đóng hồ sơ" onClick={() => setSelectedUser(null)} className="rounded-xl px-3 py-1 text-2xl leading-none text-slate-400 hover:bg-slate-100">×</button>
            </div>
            <div role="tablist" aria-label="Thông tin nhân sự" className="mt-4 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
              {[
                ['profile', 'Thông tin chung'],
                ['attendance', 'Chấm công & lịch sử'],
                ...(currentUser.role === 'HR' ? [] : [['projects', 'Dự án tham gia']]),
                ['payroll', 'Lương & hợp đồng'],
              ].map(([tab, label]) => (
                <button key={tab} type="button" role="tab" aria-selected={detailTab === tab} onClick={() => setDetailTab(tab as typeof detailTab)} className={`rounded-xl px-3 py-2 text-xs font-semibold ${detailTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}>{label}</button>
              ))}
            </div>
            {detailTab === 'profile' && (() => {
              const profile = selectedEmployeeProfile?.profile;
              const department = departments.find((item) => String(item.id) === String(selectedUser.departmentId ?? selectedUser.department_id));
              const info = [
                ['Mã nhân sự (ID hệ thống)', String(selectedUser.id)],
                ['Ngày sinh', profile?.dateOfBirth || 'Chưa có dữ liệu'],
                ['Giới tính', profile?.gender || 'Chưa có dữ liệu'],
                ['Số điện thoại', profile?.phone || 'Chưa có dữ liệu'],
                ['Email công ty', selectedUser.email],
                ['Địa chỉ', profile?.address || 'Chưa có dữ liệu'],
                ['CCCD/CMND', profile?.cccd || 'Chưa có dữ liệu'],
                ['Phòng ban', department?.name || 'Chưa phân phòng ban'],
                ['Vai trò hệ thống', (selectedUser.system_role || selectedUser.role).replace(/_/g, ' ')],
                ['Ngày bắt đầu làm việc', selectedEmployeeProfile?.userCreatedAt ? new Date(selectedEmployeeProfile.userCreatedAt).toLocaleDateString('vi-VN') : 'Chưa có dữ liệu'],
                ['Trạng thái làm việc', selectedUser.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã ngừng hoạt động'],
                ['Kinh nghiệm', 'Chưa có dữ liệu'],
                ['Trạng thái tài khoản', selectedUser.status === 'ACTIVE' ? 'Đang hoạt động' : selectedUser.status],
              ];
              const jsonInfo = [
                { label: 'Kỹ năng', items: profile?.skills },
                { label: 'Học vấn', items: profile?.educations },
                { label: 'Chứng chỉ', items: profile?.certifications },
                { label: 'Ngoại ngữ', items: profile?.languages },
              ];
              return (
                <section className="mt-5">
                  <div className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 p-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl font-bold text-blue-700 shadow-sm">{(selectedUser.full_name || selectedUser.name || '?').charAt(0)}</div>
                    <div><p className="text-[10px] font-semibold uppercase tracking-wide text-blue-500">Hồ sơ nhân sự</p><h4 className="mt-1 text-lg font-bold text-slate-800">{selectedUser.full_name || selectedUser.name}</h4><p className="text-xs text-slate-500">{department?.name || 'Chưa phân phòng ban'} · {String(selectedUser.system_role || selectedUser.role).replace(/_/g, ' ')}</p></div>
                  </div>
                  <div className="mb-4 flex flex-wrap items-center justify-end gap-2"><div className="flex gap-2">{canReviewProfiles && <><input ref={cvInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" className="hidden" onChange={(event) => void importCvToDraft(event.target.files?.[0])} /><button type="button" disabled={cvBusy} onClick={() => cvInputRef.current?.click()} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-semibold text-blue-700 disabled:opacity-50">{cvBusy ? 'Đang số hóa CV…' : 'Số hóa từ CV'}</button></>}{currentUser.role !== 'MANAGER' && <button type="button" onClick={() => setIsProfileEditing((value) => !value)} className="rounded-xl bg-blue-600 px-3 py-2 text-[11px] font-semibold text-white">{isProfileEditing ? 'Đóng chỉnh sửa' : 'Chỉnh sửa hồ sơ'}</button>}</div></div>
                  {canReviewProfiles && <p className="-mt-2 mb-3 text-[10px] text-slate-400">Tối đa 20 lượt số hóa mỗi ngày; lượt bắt đầu xử lý vẫn được tính nếu Gemini quá tải hoặc hết thời gian chờ.</p>}
                  {cvError && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cvError}</p>}
                  {isProfileEditing && cvIdentity && <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"><p className="font-semibold">Dữ liệu từ CV đang ở dạng bản nháp. Kiểm tra các trường bên dưới rồi bấm “Lưu hồ sơ”.</p><p className="mt-1">Tên trên CV: {cvIdentity.extractedName || 'Không nhận diện được'} · Email trên CV: {cvIdentity.extractedEmail || 'Không nhận diện được'}</p><p className="mt-1">Tài khoản đang cập nhật: {selectedUser.full_name || selectedUser.name} · {selectedUser.email}. Tên và email đăng nhập không bị thay đổi.</p><details className="mt-2"><summary className="cursor-pointer font-semibold">Xem toàn bộ kết quả nhận diện</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-white/70 p-2 text-[10px]">{JSON.stringify(cvIdentity, null, 2)}</pre></details></div>}
                  {isProfileEditing && <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/40 p-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-[11px] text-slate-600">Số điện thoại<input value={profileDraft.phone} onChange={(event) => setProfileDraft({ ...profileDraft, phone: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" /></label><label className="text-[11px] text-slate-600">Ngày sinh<input type="date" value={profileDraft.dateOfBirth} onChange={(event) => setProfileDraft({ ...profileDraft, dateOfBirth: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" /></label><label className="text-[11px] text-slate-600">Giới tính<input value={profileDraft.gender} onChange={(event) => setProfileDraft({ ...profileDraft, gender: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" /></label><label className="text-[11px] text-slate-600">CCCD/CMND<input maxLength={12} value={profileDraft.cccd} onChange={(event) => setProfileDraft({ ...profileDraft, cccd: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" /></label><label className="text-[11px] text-slate-600 sm:col-span-2">Địa chỉ<input value={profileDraft.address} onChange={(event) => setProfileDraft({ ...profileDraft, address: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" /></label><div className="sm:col-span-2 space-y-3">{(['skills', 'educations', 'certifications', 'languages'] as const).map((field) => { const items = draftArray(field); const labels: Record<string, string> = { skills: 'Kỹ năng', educations: 'Học vấn', certifications: 'Chứng chỉ', languages: 'Ngoại ngữ' }; const keys: Record<string, string[]> = { skills: ['name', 'level'], educations: ['school', 'major', 'degree', 'startYear', 'endYear'], certifications: ['name', 'level', 'issuer', 'issuedDate', 'expirationDate'], languages: ['name', 'level'] }; return <div key={field} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-700">{labels[field]}</span><button type="button" onClick={() => updateDraftArray(field, [...items, {}])} className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-600">+ Thêm</button></div><div className="mt-2 space-y-2">{items.map((item, index) => <div key={index} className="rounded-lg bg-slate-50 p-2"><div className="grid gap-2 sm:grid-cols-2">{keys[field].map((key) => <input key={key} placeholder={formatJsonKey(key)} value={item[key] || ''} onChange={(event) => updateDraftArray(field, items.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: event.target.value } : row))} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px]" />)}</div><button type="button" onClick={() => updateDraftArray(field, items.filter((_, rowIndex) => rowIndex !== index))} className="mt-2 text-[10px] font-semibold text-red-500">Xóa mục này</button></div>)}</div></div>; })}<div className="rounded-xl border border-slate-200 bg-white p-3"><span className="text-xs font-semibold text-slate-700">Thông tin bổ sung</span><div className="mt-2 grid gap-2 sm:grid-cols-2">{['hobbies', 'careerObjective', 'additionalInfo'].map((key) => { let notes: Record<string, unknown> = {}; try { notes = JSON.parse(profileDraft.notes) || {}; } catch {} return <label key={key} className="text-[10px] text-slate-500">{formatJsonKey(key)}<input value={String(notes[key] || '')} onChange={(event) => setProfileDraft({ ...profileDraft, notes: JSON.stringify({ ...notes, [key]: event.target.value }) })} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[11px]" /></label>; })}</div></div></div></div>{profileError && <p className="mt-2 text-xs text-red-600">{profileError}</p>}<div className="mt-3 flex justify-end"><button type="button" disabled={profileSaving} onClick={() => void saveEmployeeProfile()} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{profileSaving ? 'Đang lưu...' : 'Lưu hồ sơ'}</button></div></div>}
                  {isProfileEditing && <div className="mb-4 grid gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4"><div className="rounded-xl border border-slate-200 bg-white p-3"><h5 className="text-xs font-semibold text-slate-700">Tóm tắt nghề nghiệp & kinh nghiệm</h5><label className="mt-2 block text-[10px] text-slate-500">Tóm tắt nghề nghiệp<textarea value={String(readProfileNotes().professionalSummary || '')} onChange={(event) => updateProfileNote('professionalSummary', event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[11px]" /></label><label className="mt-2 block max-w-xs text-[10px] text-slate-500">Số năm kinh nghiệm<input type="number" min="0" value={String(readProfileNotes().experienceYears ?? '')} onChange={(event) => updateProfileNote('experienceYears', event.target.value === '' ? '' : Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-[11px]" /></label></div>{renderNoteRecords('workExperience', 'Quá trình làm việc', ['company', 'position', 'startDate', 'endDate', 'description'])}{renderNoteRecords('cvProjects', 'Dự án đã thực hiện', ['title', 'technologies', 'url', 'description'])}</div>}
                  {!isProfileEditing && <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {info.map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-100 bg-white p-3"><div className="text-[10px] text-slate-400">{label}</div><div className={`mt-1 break-words text-xs font-semibold ${value === 'Chờ API' ? 'text-amber-700' : 'text-slate-700'}`}>{value}</div></div>)}
                  </div>
                  <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                    <div className="mb-3 flex items-center justify-between"><div><h5 className="text-xs font-bold text-slate-800">Thông tin hồ sơ chi tiết</h5></div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-slate-500">Hồ sơ</span></div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {jsonInfo.map(({ label, items }) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between"><div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div><span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-semibold text-blue-600">{items?.length || 0}</span></div>{items?.length ? <div className="mt-2 space-y-2">{items.map((item, index) => <div key={`${label}-${index}`} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">{typeof item === 'object' && item !== null && !Array.isArray(item) ? <div className="grid gap-x-3 gap-y-1 sm:grid-cols-2">{Object.entries(item as Record<string, unknown>).map(([key, value]) => <div key={key} className="min-w-0"><div className="text-[9px] font-medium text-slate-400">{formatJsonKey(key)}</div><div className="break-words text-[11px] font-medium text-slate-700">{formatProfileValue(value)}</div></div>)}</div> : <div className="text-[11px] leading-4 text-slate-700">{formatProfileValue(item)}</div>}</div>)}</div> : <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-400">Chưa có dữ liệu</div>}</div>)}
                      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:col-span-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Thông tin bổ sung</div>
                        {profile?.notes && Object.entries(profile.notes).some(([, value]) => hasNoteValue(value)) ? (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            {Object.entries(profile.notes).filter(([, value]) => hasNoteValue(value)).map(([key, value]) => (
                              <div key={key} className={`min-w-0 rounded-xl border border-slate-100 bg-slate-50 p-3 ${['additionalInfo', 'careerObjective', 'professionalSummary', 'workExperience', 'cvProjects'].includes(key) ? 'sm:col-span-2' : ''}`}>
                                <div className="mb-2 text-[11px] font-semibold text-slate-600">{noteLabel(key)}</div>
                                <div className="text-xs leading-5 text-slate-700">{key === 'experienceYears' ? `${value} năm` : renderNoteValue(value)}</div>
                              </div>
                            ))}
                          </div>
                        ) : <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400">Chưa có dữ liệu</div>}
                      </div>
                    </div>
                  </div>
                  </>}
                </section>
              );
            })()}
            {detailTab === 'attendance' && (
              <section className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><CalendarClock className="h-5 w-5 text-amber-600" />Chấm công & lịch sử làm việc</div>
                <span className="mt-3 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold text-amber-800">Chưa khả dụng</span>
              </section>
            )}
            {detailTab === 'projects' && (
              <section className="mt-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><BriefcaseBusiness className="h-5 w-5 text-blue-600" />Dự án nhân sự tham gia</div>
                {projectsError && <div role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{projectsError}</div>}
                {projectsLoading ? <div className="py-12 text-center text-xs text-slate-400">Đang tải dự án tham gia...</div> : (
                  <div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-100">
                    {employeeProjects.map((membership) => (
                      <div key={membership.projectId} className="flex flex-wrap items-center gap-3 p-4">
                        <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{membership.projectName}</div><div className="mt-1 text-[11px] text-slate-500">Vai trò dự án: {membership.projectRole.replace(/_/g, ' ')}</div></div>
                        {currentUser.role !== 'MANAGER' && <button type="button" onClick={() => { setFilter('projectId', String(membership.projectId)); setAdminArea('PROJECTS'); setActiveTab('projects'); setSelectedUser(null); }} className="rounded-xl border border-blue-100 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Mở dự án</button>}
                      </div>
                    ))}
                    {!employeeProjects.length && !projectsError && <div className="py-12 text-center text-xs text-slate-400">Nhân sự chưa tham gia dự án nào.</div>}
                  </div>
                )}
              </section>
            )}
            {detailTab === 'payroll' && (
              <section className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/60 p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><FileText className="h-5 w-5 text-amber-600" />Lương & hợp đồng</div>
                <span className="mt-3 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold text-amber-800">Chưa khả dụng</span>
              </section>
            )}
          </div>
        </div>
      )}
      </div>

      {(isFormOpen || (activeSection === 'create' && canManageAccounts)) && (
        <div className={activeSection === 'create' ? 'rounded-3xl border border-slate-100 bg-white p-5 shadow-sm' : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4'} onMouseDown={() => {
          if (activeSection !== 'create') setIsFormOpen(false);
        }}>
          <form onSubmit={submit} onMouseDown={(event) => event.stopPropagation()} className={`w-full ${activeSection === 'create' ? 'space-y-4' : 'max-h-[calc(100dvh-2rem)] max-w-lg space-y-4 overflow-y-auto overscroll-contain rounded-3xl bg-white p-5 shadow-xl'}`}>
            <h3 className="text-sm font-bold text-slate-800">{editingUser ? 'Cập nhật nhân sự' : 'Thêm nhân sự mới'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-xs text-slate-500">Họ tên<input required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>
              <label className="text-xs text-slate-500">Email<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>
              {!editingUser && <label className="text-xs text-slate-500">Mật khẩu<input required minLength={6} type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl text-slate-800" /></label>}
              <label className="text-xs text-slate-500">Phòng ban<select value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl"><option value="">Không chọn</option>{visibleDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
              <label className="text-xs text-slate-500 md:col-span-2">Vai trò hệ thống<select disabled={!canManagePermissions} value={form.systemRole} onChange={(event) => setForm({ ...form, systemRole: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl disabled:bg-slate-100 disabled:text-slate-500"><option value="EMPLOYEE">Employee</option>{canManagePermissions && <><option value="MANAGER">Manager</option><option value="HR">Quản lý nhân sự (HR)</option></>}{isAdmin() && <option value="ADMIN">Admin</option>}</select></label>
              <label className="text-xs text-slate-500 md:col-span-2">Trạng thái<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="mt-1 w-full px-3 py-2 border rounded-xl"><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Đã ngừng hoạt động</option></select></label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => {
              if (editingUser) setIsFormOpen(false);
              else setActiveSection('staff');
            }} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold">Hủy</button><button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold">Lưu</button></div>
          </form>
        </div>
      )}
    </div>
  );
};
