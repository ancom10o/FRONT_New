import { confirmAction } from '../../components/common/ConfirmDialog';
import { rowAction } from '../../components/common/rowAction';
import { UserAvatar } from '../../components/common/UserAvatar';
import { StaffProfileDialog } from '../members/StaffProfileDialog';
import { useDialog } from '../../hooks/useDialog';
import { displayLabel } from '../../components/common/displayLabel';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Building2, Edit2, Mail, Plus, Search, X } from 'lucide-react';
import { departmentApi } from '../../services/api/department.api';
import { userApi } from '../../services/api/user.api';
import { Department, User } from '../../types';
import { useAuthStore } from '../../store/auth.store';

type DepartmentForm = { name: string; description: string };
const emptyForm: DepartmentForm = { name: '', description: '' };

export const DepartmentManagement: React.FC = () => {
  const { isAdmin, departmentAccess, currentUser } = useAuthStore();
  const canManageDepartments = isAdmin() || currentUser.role === 'HR';
  const [candidate, setCandidate] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState<DepartmentForm>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedDepartment, setSelectedDepartment] = useState<Department | null>(null);

  const dialogRef = useDialog<HTMLFormElement>(isFormOpen && !selectedDepartment, () => { if (!isSaving) closeForm(); });
  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [departmentData, userData] = await Promise.all([departmentApi.getDepartments(), userApi.getUsers()]);
      setDepartments(departmentData);
      setUsers(userData);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải danh sách phòng ban');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const filteredDepartments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return departments.filter((department) =>
      !term || `${department.name} ${department.description || ''}`.toLowerCase().includes(term)
    );
  }, [departments, search]);

  const closeForm = () => {
    setEditing(null);
    setForm(emptyForm);
    setIsFormOpen(false);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setIsFormOpen(true);
  };

  const openEdit = (department: Department) => {
    setEditing(department);
    setForm({
      name: department.name,
      description: department.description || '',
    });
    setIsFormOpen(true);
  };

  const saveDepartment = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
      };
      if (editing) await departmentApi.updateDepartment(editing.id, payload);
      else await departmentApi.createDepartment(payload);
      closeForm();
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Không thể lưu phòng ban');
    } finally {
      setIsSaving(false);
    }
  };

  const openDepartment = (department: Department) => {
    setSelectedDepartment(department);
    setError('');
  };

  const departmentTarget = useAuthStore(state => state.notificationTarget?.departmentId);
  useEffect(() => {
    if (!departmentTarget || !departments.length) return;
    const target = departments.find(item => String(item.id) === departmentTarget);
    if (target) setSelectedDepartment(target);
    useAuthStore.getState().setNotificationTarget(null);
  }, [departmentTarget, departments]);

  const memberCount = (departmentId: number | string) =>
    users.filter((user) => user.status === 'ACTIVE' && String(user.departmentId ?? user.department_id) === String(departmentId)).length;

  useEffect(() => { setCandidate(''); }, [selectedDepartment?.id]);

  const selectedUsers = selectedDepartment
    ? users.filter((user) => user.status === 'ACTIVE' && String(user.departmentId ?? user.department_id) === String(selectedDepartment.id))
    : [];

  if (selectedDepartment) {
    const department = selectedDepartment;
    const isHr = String(department.id) === String(departmentAccess?.hrDepartmentId);
    const canAppoint = departmentAccess && (isAdmin() || (currentUser.role === 'HR' && departmentAccess.hrHead));
    const changesOwnOffice = isHr && !isAdmin() && departmentAccess?.hrHead;
    const candidates = selectedUsers.filter(user => user.role === (isHr ? 'HR' : 'MANAGER')
      && !departments.some(d => String(d.manager_id) === String(user.id)));
    const next = candidates.find(user => String(user.id) === candidate);
    const changeHead = async (person?: User) => {
      if (!canAppoint || isSaving) return;
      const action = person ? (department.manager_id ? 'Thay thế' : 'Bổ nhiệm') : 'Miễn nhiệm';
      if (!await confirmAction({
        title: action + ' trưởng phòng?', subject: department.name, tone: 'amber',
        changes: [['Trưởng phòng', department.managerName || 'Chưa bổ nhiệm', person?.name || 'Chưa bổ nhiệm']],
        message: changesOwnOffice
          ? (person
            ? 'Bạn sẽ mất quyền Trưởng phòng Nhân sự ngay sau khi xác nhận. Người thay thế sẽ nhận quyền này.'
            : 'Bạn sẽ mất quyền Trưởng phòng Nhân sự ngay sau khi xác nhận. Chỉ Admin có thể bổ nhiệm lại khi vị trí này đang trống.')
          : isHr ? 'Quyền quản trị nhân sự sẽ chuyển theo chức vụ.' : 'Vai trò hệ thống của các tài khoản vẫn giữ nguyên.',
        action,
      })) return;
      setIsSaving(true);
      setError('');
      try {
        const saved = await departmentApi.changeHead(department.id, person ? String(person.id) : null);
        if (changesOwnOffice && departmentAccess) {
          useAuthStore.setState({ departmentAccess: { ...departmentAccess, hrHead: false } });
        }
        setDepartments(list => list.map(d => d.id === saved.id ? saved : d));
        setSelectedDepartment(current => current?.id === saved.id ? saved : current);
        setCandidate('');
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Không thể thay đổi trưởng phòng.');
      } finally {
        setIsSaving(false);
      }
    };

    return (
      <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
        <div className="shrink-0 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
          <button type="button" onClick={() => setSelectedDepartment(null)} className="mb-5 flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-blue-600">
            <ArrowLeft className="h-4 w-4" />Quay lại danh sách phòng ban
          </button>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><Building2 className="h-7 w-7" /></div>
              <div><h2 className="text-xl font-bold text-slate-800">{selectedDepartment.name}</h2><p className="mt-1 text-xs text-slate-400">{selectedDepartment.description || 'Chưa có mô tả'}</p></div>
            </div>
            <div className="rounded-2xl bg-blue-50 px-4 py-3">
              <div className="text-[10px] text-blue-500">Nhân sự đang hoạt động</div>
              <div className="mt-1 text-xl font-bold text-blue-700">{selectedUsers.length}</div>
            </div>
          </div>
        </div>

        {error && <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}

        <section className="shrink-0 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Trưởng phòng</h3>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <div role="status" className="mr-auto flex flex-wrap items-center gap-2">
                {department.manager_id ? <>
                  <span className="text-sm font-semibold text-slate-800">{department.managerName}</span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">Đã bổ nhiệm</span>
                </> : <span className="text-slate-500">Chưa bổ nhiệm{canAppoint && !candidates.length && ' · Chưa có ứng viên phù hợp'}</span>}
              </div>
              {canAppoint && <>
                {candidates.length === 0 && department.manager_id && <span className="text-slate-500">Chưa có ứng viên thay thế phù hợp.</span>}
                {candidates.length > 0 && <>
                  <select aria-label="Chọn trưởng phòng" value={candidate} disabled={isSaving}
                    onChange={event => setCandidate(event.target.value)}
                    className="min-w-56 rounded-xl border border-slate-200 bg-white px-3 py-2">
                    <option value="">Chọn người phụ trách</option>
                    {candidates.map(user => <option key={user.id} value={user.id}>{user.name} · {user.email}</option>)}
                  </select>
                  <button disabled={!next || isSaving} onClick={() => changeHead(next)}
                    className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
                    {department.manager_id ? 'Thay thế' : 'Bổ nhiệm'}
                  </button>
                </>}
                {department.manager_id && <button disabled={isSaving} onClick={() => changeHead()}
                  className="rounded-xl border border-red-200 px-4 py-2 font-semibold text-red-600">Miễn nhiệm</button>}
              </>}
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-sm font-bold text-slate-800">Nhân sự thuộc phòng ban ({selectedUsers.length})</h3></div>
          <div className="bounded-list-region divide-y divide-slate-100">
            {selectedUsers.map((user) => (
              <div key={user.id} className="relative grid hover:bg-blue-50/50 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 px-5 py-4 md:grid-cols-[2.5rem_minmax(0,1fr)_40%]">
                <UserAvatar id={user.id} name={user.full_name || user.name} className="h-10 w-10 bg-blue-100 text-sm text-blue-700"/>
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-slate-800">{user.full_name || user.name}</div><div className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-400"><Mail className="h-3 w-3" />{user.email}</div></div>
                <dl className="col-span-2 grid grid-cols-2 items-start gap-3 md:col-span-1">
                  <div>
                    <dt className="text-[11px] text-slate-500">Vai trò</dt>
                    <dd className="mt-1 text-xs font-medium leading-5 text-slate-700">{displayLabel(user.system_role || user.role)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">Trạng thái tài khoản</dt>
                    <dd className="mt-1 w-fit rounded-full bg-emerald-50 px-2 text-[11px] font-medium leading-5 text-emerald-700">{displayLabel(user.status)}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  aria-label={`Xem hồ sơ ${user.full_name || user.name} (${user.email})`}
                  aria-haspopup="dialog"
                  onClick={() => setSelectedUser(user)}
                  className="absolute inset-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500"
                />
              </div>
            ))}
            {!selectedUsers.length && <div className="py-14 text-center text-xs text-slate-400">Phòng ban chưa có nhân sự đang hoạt động.</div>}
          </div>
        </section>
        {selectedUser && <StaffProfileDialog selectedUser={selectedUser} departments={departments} onClose={() => setSelectedUser(null)} />}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <div className="shrink-0 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-sm font-bold text-slate-800">Phòng ban</h2></div>
          {(isAdmin() || departmentAccess?.hrHead) && <button onClick={openCreate} className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold"><Plus className="w-4 h-4" />Thêm phòng ban</button>}
        </div>
        <label className="relative mt-4 block max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm phòng ban..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400" /></label>
      </div>

      {error && <div className="shrink-0 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      {loading ? (
        <div className="bg-white rounded-3xl p-16 text-center text-sm text-slate-400">Đang tải phòng ban...</div>
      ) : (
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
          <div className="shrink-0 border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-bold text-slate-800">Danh sách phòng ban</h3>
          </div>
          <div className="bounded-list-region">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Tên phòng ban</th>
                  <th className="px-4 py-3 font-semibold">Trưởng phòng</th>
                  <th className="px-4 py-3 text-center font-semibold">Số nhân viên</th>
                  <th className="px-4 py-3 font-semibold">Tình trạng nhân sự</th>
                  {canManageDepartments && <th className="px-5 py-3 text-right font-semibold">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDepartments.map((department) => {
                  const count = memberCount(department.id);
                  return (
                    <tr key={department.id} {...rowAction(`Mở phòng ban ${department.name}`, () => openDepartment(department))} className="cursor-pointer focus-visible:outline-blue-500 transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Building2 className="h-4 w-4" /></span><span><span className="block font-semibold text-slate-800">{department.name}</span><span className="mt-0.5 block max-w-xs truncate text-[10px] text-slate-400">{department.description || 'Chưa có mô tả'}</span></span></div></td>
                      <td className="px-4 py-3.5 text-slate-600">{department.managerName || 'Chưa bổ nhiệm'}</td>
                      <td className="px-4 py-3.5 text-center font-semibold text-slate-700">{count}</td>
                      <td className="px-4 py-3.5"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${count ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{count ? 'Có nhân sự' : 'Chưa có nhân sự'}</span></td>
                      {canManageDepartments && (
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end gap-1">
                            <button title="Sửa phòng ban" onClick={() => openEdit(department)} className="rounded-lg p-1.5 hover:bg-blue-50"><Edit2 className="h-3.5 w-3.5 text-blue-600" /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {!filteredDepartments.length && <tr><td colSpan={canManageDepartments ? 5 : 4} className="px-5 py-14 text-center text-slate-400"><Building2 className="mx-auto mb-2 h-7 w-7" />Không tìm thấy phòng ban.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onMouseDown={closeForm}>
          <form ref={dialogRef} role="dialog" aria-modal="true" aria-label="Thông tin phòng ban" onSubmit={saveDepartment} onMouseDown={(event) => event.stopPropagation()} className="popup-panel w-full max-w-lg bg-white rounded-3xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-slate-800">{editing ? 'Cập nhật phòng ban' : 'Thêm phòng ban'}</h3><button type="button" onClick={closeForm} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <div className="popup-body space-y-4">
            <label className="block text-xs text-slate-500">Tên phòng ban<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm text-slate-800 outline-none focus:border-blue-400" /></label>
            <label className="block text-xs text-slate-500">Mô tả<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl text-sm text-slate-800 outline-none focus:border-blue-400 resize-none" /></label>
            </div>
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={closeForm} className="px-4 py-2 bg-slate-100 rounded-xl text-xs font-semibold">Hủy</button><button disabled={isSaving} type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold disabled:opacity-60">{isSaving ? 'Đang lưu...' : 'Lưu phòng ban'}</button></div>
          </form>
        </div>
      )}
    </div>
  );
};
