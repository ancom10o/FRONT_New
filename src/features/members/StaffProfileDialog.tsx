import { isFinishedProject } from '../tasks/projectStatus';
import { UserAvatar } from '../../components/common/UserAvatar';
import { profileChanges } from './profileChanges';
import { confirmAction } from '../../components/common/ConfirmDialog';
import { useDialog } from '../../hooks/useDialog';
import { fieldLabel as formatJsonKey, renderValue as formatProfileValue } from '../../components/common/profileFields';
import { displayLabel, formatDate } from '../../components/common/displayLabel';
import React, { useEffect, useRef, useState } from 'react';
import { BriefcaseBusiness } from 'lucide-react';
import { userApi, type ProfileProject } from '../../services/api/user.api';
import { projectMemberApi } from '../../services/api/project-member.api';
import { employeeProfileApi, EmployeeProfile, CvExtraction } from '../../services/api/employee-profile.api';
import { Department, User } from '../../types';
import { useAuthStore } from '../../store/auth.store';
import { useFilterStore } from '../../store/filter.store';

type EmployeeProject = ProfileProject;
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

type Props = { selectedUser: User; departments: Department[]; onClose: () => void };

export const StaffProfileDialog = ({ selectedUser, departments, onClose }: Props) => {
  const { isAdmin, currentUser, setAdminArea, setActiveTab } = useAuthStore();
  const canReviewProfiles = isAdmin() || currentUser.role === 'HR';
  const setFilter = useFilterStore((state) => state.setFilter);
  const [detailTab, setDetailTab] = useState<'profile' | 'projects'>('profile');
  const [employeeProjects, setEmployeeProjects] = useState<EmployeeProject[]>([]);
  const [projectFilter, setProjectFilter] = useState<'all' | 'active' | 'past'>('all');
  const groups = {
    all: employeeProjects,
    active: employeeProjects.filter(p => p.participating),
    past: employeeProjects.filter(p => !p.participating),
  };
  const visibleProjects = groups[projectFilter];
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [selectedEmployeeProfile, setSelectedEmployeeProfile] = useState<EmployeeProfile | null>(null);
  const targetRole = selectedEmployeeProfile?.systemRole ?? selectedUser.role;
  const canEditProfile = isAdmin() || (
    currentUser.role === 'HR' && (targetRole === 'EMPLOYEE' || targetRole === 'MANAGER')
  );
  const [isProfileEditing, setIsProfileEditing] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ phone: '', dateOfBirth: '', gender: '', address: '', cccd: '', skills: '[]', educations: '[]', certifications: '[]', languages: '[]', notes: '{}' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState('');
  const [cvIdentity, setCvIdentity] = useState<CvExtraction | null>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);
  const profileDialogRef = useDialog(true, onClose);

  useEffect(() => {
    if (detailTab !== 'projects') return;
    let active = true;
    setProjectFilter('all');
    setEmployeeProjects([]);
    setProjectsError('');
    setProjectsLoading(true);
    const loadProjects = async () => {
        if (currentUser.role === 'MANAGER') {
          const memberships = await projectMemberApi.getDepartmentMemberships();
          if (active) setEmployeeProjects(memberships.filter((member) => String(member.userId) === String(selectedUser.id))
            .map(member => ({ ...member, participating: !isFinishedProject(member.projectStatus) && member.projectStatus !== 'CANCELLED' })));
          return;
        }
        const history = await userApi.getProjectHistory(selectedUser.id);
        if (active) setEmployeeProjects(history);
    };
    void loadProjects()
      .catch((error) => {
        if (active) setProjectsError(error instanceof Error ? error.message : 'Không thể tải dự án tham gia.');
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => { active = false; };
  }, [selectedUser.id, detailTab, currentUser.role]);

  useEffect(() => {
    let active = true;
    employeeProfileApi.getByUserId(selectedUser.id)
      .then((profile) => { if (active) { setSelectedEmployeeProfile(profile); setIsProfileEditing(false); setProfileDraft({ phone: profile.profile?.phone || '', dateOfBirth: profile.profile?.dateOfBirth || '', gender: profile.profile?.gender || '', address: profile.profile?.address || '', cccd: profile.profile?.cccd || '', skills: JSON.stringify(profile.profile?.skills || [], null, 2), educations: JSON.stringify(profile.profile?.educations || [], null, 2), certifications: JSON.stringify(profile.profile?.certifications || [], null, 2), languages: JSON.stringify(profile.profile?.languages || [], null, 2), notes: JSON.stringify(profile.profile?.notes || {}, null, 2) }); } })
      .catch(() => { if (active) setSelectedEmployeeProfile(null); });
    return () => { active = false; };
  }, [selectedUser.id]);

  const saveEmployeeProfile = async () => {
    try {
      setProfileSaving(true); setProfileError('');
      const parseJson = (value: string, fallback: unknown) => { try { return JSON.parse(value); } catch { return fallback; } };
      const payload = { phone: profileDraft.phone || null, dateOfBirth: profileDraft.dateOfBirth || null, gender: profileDraft.gender || null, address: profileDraft.address || null, cccd: profileDraft.cccd || null, departmentBusiness: selectedEmployeeProfile?.profile?.departmentBusiness || null, skills: parseJson(profileDraft.skills, []), educations: parseJson(profileDraft.educations, []), certifications: parseJson(profileDraft.certifications, []), languages: parseJson(profileDraft.languages, []), notes: parseJson(profileDraft.notes, {}) };
      const changes = profileChanges(selectedEmployeeProfile?.profile, payload);
      if (!changes.length) { setIsProfileEditing(false); return; }
      if (!await confirmAction({
        title: 'Lưu thay đổi hồ sơ?', subject: selectedUser.full_name || selectedUser.name, changes, action: 'Lưu hồ sơ',
      })) return;
      const updated = await employeeProfileApi.updateByUserId(selectedUser.id, payload);
      setSelectedEmployeeProfile(updated); setIsProfileEditing(false); setCvIdentity(null);
    } catch (error) { setProfileError(error instanceof Error ? error.message : 'Không thể lưu hồ sơ.'); } finally { setProfileSaving(false); }
  };

  const importCvToDraft = async (file?: File) => {
    if (!file) return;
    setCvBusy(true); setCvError(''); setProfileError(''); setCvIdentity(null);
    try {
      const result = await employeeProfileApi.extractCv(file, Number(selectedUser.id));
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onClose}>
      <div ref={profileDialogRef} role="dialog" aria-modal="true" aria-label="Hồ sơ nhân sự" onMouseDown={(event) => event.stopPropagation()} className="popup-panel w-full max-w-5xl rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <UserAvatar id={selectedUser.id} name={selectedUser.full_name || selectedUser.name} src={selectedEmployeeProfile?.profile?.avatarUrl} className="h-12 w-12 bg-blue-100 text-lg text-blue-700"/>
            <div><h3 className="text-base font-bold text-slate-800">{selectedUser.full_name || selectedUser.name}</h3><p className="mt-1 text-xs text-slate-400">{selectedUser.email}</p></div>
          </div>
          <button type="button" aria-label="Đóng hồ sơ" onClick={onClose} className="rounded-xl px-3 py-1 text-2xl leading-none text-slate-400 hover:bg-slate-100">×</button>
        </div>
        <div role="tablist" aria-label="Thông tin nhân sự" className="mt-4 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
          {[
            ['profile', 'Thông tin chung'],
            ['projects', 'Dự án tham gia'],
          ].map(([tab, label]) => (
            <button key={tab} type="button" role="tab" aria-selected={detailTab === tab} onClick={() => setDetailTab(tab as typeof detailTab)} className={`rounded-xl px-3 py-2 text-xs font-semibold ${detailTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}>{label}</button>
          ))}
        </div>
        <div className="popup-body">
        {detailTab === 'profile' && (() => {
          const profile = selectedEmployeeProfile?.profile;
          const department = departments.find((item) => String(item.id) === String(selectedUser.departmentId ?? selectedUser.department_id));
          const showDepartment = selectedUser.role !== 'ADMIN';
          const info = [

            ['Ngày sinh', profile?.dateOfBirth || 'Chưa có dữ liệu'],
            ['Giới tính', profile?.gender || 'Chưa có dữ liệu'],
            ['Số điện thoại', profile?.phone || 'Chưa có dữ liệu'],
            ['Email công ty', selectedUser.email],
            ['Địa chỉ', profile?.address || 'Chưa có dữ liệu'],
            ['CCCD/CMND', profile?.cccd || 'Chưa có dữ liệu'],
            ...(showDepartment ? [['Phòng ban', department?.name || 'Chưa phân phòng ban']] : []),
            ['Vai trò hệ thống', displayLabel(selectedUser.system_role || selectedUser.role)],
            ['Ngày bắt đầu làm việc', selectedEmployeeProfile?.userCreatedAt ? formatDate(selectedEmployeeProfile.userCreatedAt) : 'Chưa có dữ liệu'],


            ['Trạng thái tài khoản', selectedUser.status === 'ACTIVE' ? 'Đang hoạt động' : displayLabel(selectedUser.status)],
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
                <UserAvatar id={selectedUser.id} name={selectedUser.full_name || selectedUser.name} src={selectedEmployeeProfile?.profile?.avatarUrl} className="h-14 w-14 bg-white text-2xl text-blue-700 shadow-sm"/>
                <div><p className="text-[10px] font-semibold uppercase tracking-wide text-blue-500">Hồ sơ nhân sự</p><h4 className="mt-1 text-lg font-bold text-slate-800">{selectedUser.full_name || selectedUser.name}</h4><p className="text-xs text-slate-500">{showDepartment && <>{department?.name || 'Chưa phân phòng ban'} · </>}{displayLabel(selectedUser.system_role || selectedUser.role)}</p></div>
              </div>
              <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
                {canReviewProfiles && (isAdmin() || (targetRole !== 'ADMIN' && selectedUser.role !== 'ADMIN')) && <>
                  <input ref={cvInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" className="hidden" onChange={(event) => void importCvToDraft(event.target.files?.[0])} />
                  <button type="button" disabled={cvBusy} onClick={() => cvInputRef.current?.click()} className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-semibold text-blue-700 disabled:opacity-50">{cvBusy ? 'Đang số hóa CV…' : 'Số hóa từ CV'}</button>
                </>}
                {canEditProfile && (
                  <button type="button" disabled={!selectedEmployeeProfile || profileSaving || cvBusy}
                    onClick={() => setIsProfileEditing((value) => !value)}
                    className="rounded-xl bg-blue-600 px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-50">
                    {isProfileEditing ? 'Đóng chỉnh sửa' : 'Chỉnh sửa hồ sơ'}
                  </button>
                )}
              </div>
              {cvError && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cvError}</p>}
              {isProfileEditing && cvIdentity && <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"><p className="font-semibold">Dữ liệu từ CV đang ở dạng bản nháp. Kiểm tra các trường bên dưới rồi bấm “Lưu hồ sơ”.</p><p className="mt-1">Tên trên CV: {cvIdentity.extractedName || 'Không nhận diện được'} · Email trên CV: {cvIdentity.extractedEmail || 'Không nhận diện được'}</p><p className="mt-1">Tài khoản đang cập nhật: {selectedUser.full_name || selectedUser.name} · {selectedUser.email}. Tên và email đăng nhập không bị thay đổi.</p></div>}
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
        {detailTab === 'projects' && (
          <section className="mt-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><BriefcaseBusiness className="h-5 w-5 text-blue-600" />Dự án nhân sự tham gia</div>
            {projectsError && <div role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{projectsError}</div>}
            {!projectsError && (projectsLoading ? <div className="py-12 text-center text-xs text-slate-400">Đang tải dự án tham gia...</div> : (
              <>
              <div role="group" aria-label="Lọc dự án tham gia" className="mt-4 grid grid-cols-3 gap-2">
                {([['all', 'Tổng số dự án', 'bg-blue-50 text-blue-700'],
                  ['active', 'Đang tham gia', 'bg-emerald-50 text-emerald-700'],
                  ['past', 'Đã tham gia', 'bg-slate-100 text-slate-700']] as const).map(([key, label, style]) =>
                  <button key={key} type="button" aria-pressed={projectFilter === key} onClick={() => setProjectFilter(key)}
                    className={`min-w-0 rounded-xl p-2 text-left ring-inset transition hover:shadow-sm sm:p-3 ${style} ${projectFilter === key ? 'ring-2 ring-blue-600' : ''}`}>
                    <span className="block text-xl font-bold">{groups[key].length}</span>
                    <span className="block text-xs font-semibold">{label}</span>
                  </button>
                )}
              </div>
              <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-100">
                {visibleProjects.map((membership) => (
                  <div key={membership.projectId} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{membership.projectName} · {membership.participating ? 'Đang tham gia' : 'Đã tham gia'}</div><div className="mt-1 text-[11px] text-slate-500">Vai trò dự án: {displayLabel(membership.projectRole)}</div></div>
                    {membership.projectStatus === 'FROZEN' && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">Đã tạm dừng</span>}
                    {currentUser.role !== 'MANAGER' && <button type="button" onClick={() => { setFilter('projectId', String(membership.projectId)); setAdminArea('PROJECTS'); setActiveTab('projects'); onClose(); }} className="rounded-xl border border-blue-100 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Mở dự án</button>}
                  </div>
                ))}
                {!visibleProjects.length && <div className="py-12 text-center text-xs text-slate-500">
                  {employeeProjects.length ? 'Không có dự án trong nhóm này.' : 'Nhân sự chưa tham gia dự án nào.'}
                </div>}
              </div>
              </>
            ))}
          </section>
        )}
        </div>
      </div>
    </div>
  );
};
