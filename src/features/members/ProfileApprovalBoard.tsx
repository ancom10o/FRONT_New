import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Download, FilePenLine, FileText, Pencil, Send, XCircle } from 'lucide-react';
import { ProfileChangeEvidence, ProfileChangeRequest, profileChangeRequestApi } from '../../services/api/profile-change-request.api';

const labels: Record<string, string> = {
  avatarUrl: 'Ảnh đại diện',
  phone: 'Số điện thoại',
  dateOfBirth: 'Ngày sinh',
  gender: 'Giới tính',
  address: 'Địa chỉ',
  cccd: 'CCCD/CMND',
  departmentBusiness: 'Nghiệp vụ phòng ban',
  skills: 'Kỹ năng',
  educations: 'Học vấn',
  certifications: 'Chứng chỉ',
  languages: 'Ngoại ngữ',
  notes: 'Thông tin bổ sung',
};

const renderValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'Chưa có dữ liệu';
  if (Array.isArray(value)) {
    return value.length
      ? value.map((item) => typeof item === 'object' && item !== null
        ? Object.entries(item as Record<string, unknown>).filter(([, part]) => part !== null && part !== '').map(([key, part]) => `${key}: ${part}`).join(' · ')
        : String(item)).join(', ')
      : 'Chưa có dữ liệu';
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, part]) => part !== null && part !== '')
      .map(([key, part]) => `${key}: ${renderValue(part)}`).join(' · ') || 'Chưa có dữ liệu';
  }
  return String(value);
};

export const ProfileApprovalBoard: React.FC = () => {
  const [requests, setRequests] = useState<ProfileChangeRequest[]>([]);
  const [selected, setSelected] = useState<ProfileChangeRequest | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [proposedValues, setProposedValues] = useState<Record<string, string>>({});
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    profileChangeRequestApi.getAll()
      .then(setRequests)
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Không thể tải yêu cầu phê duyệt.'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const groups = useMemo(() => ({
    PENDING: requests.filter((item) => item.status === 'PENDING'),
    APPROVED: requests.filter((item) => item.status === 'APPROVED'),
    REJECTED: requests.filter((item) => item.status === 'REJECTED'),
  }), [requests]);

  const review = async (approved: boolean) => {
    if (!selected || (!approved && !note.trim())) {
      if (!approved) setError('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      let editedData: Record<string, unknown> | undefined;
      if (approved && editMode) {
        editedData = {};
        for (const [key, originalValue] of Object.entries(selected.requestedData || {})) {
          const value = proposedValues[key] ?? '';
          if (originalValue !== null && typeof originalValue === 'object') {
            try {
              editedData[key] = JSON.parse(value);
            } catch {
              setFieldError(`Trường “${labels[key] || key}” cần có nội dung JSON hợp lệ.`);
              return;
            }
          } else {
            editedData[key] = value.trim() === '' ? null : value;
          }
        }
      }
      setSaving(true);
      setError('');
      await profileChangeRequestApi.review(selected.id, approved, note.trim(), editedData);
      setSelected(null);
      setNote('');
      setEditMode(false);
      setFieldError('');
      load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể xử lý yêu cầu.');
    } finally {
      setSaving(false);
    }
  };

  const downloadEvidence = async (file: ProfileChangeEvidence) => {
    try {
      setDownloadingId(file.id);
      setError('');
      const blob = await profileChangeRequestApi.downloadEvidence(file.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải tệp minh chứng.');
    } finally {
      setDownloadingId(null);
    }
  };

  const columns: Array<{ status: keyof typeof groups; title: string; icon: React.ElementType; color: string }> = [
    { status: 'PENDING', title: 'Chờ phê duyệt', icon: Clock3, color: 'border-amber-100 bg-amber-50/50 text-amber-700' },
    { status: 'APPROVED', title: 'Đã phê duyệt', icon: CheckCircle2, color: 'border-emerald-100 bg-emerald-50/50 text-emerald-700' },
    { status: 'REJECTED', title: 'Đã từ chối', icon: XCircle, color: 'border-rose-100 bg-rose-50/50 text-rose-700' },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-800">Phê duyệt chỉnh sửa thông tin</h2>
            <p className="mt-1 text-xs text-slate-400">So sánh thông tin cũ và thông tin nhân viên đề nghị cập nhật; kiểm tra minh chứng trước khi duyệt.</p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">{groups.PENDING.length} yêu cầu chờ duyệt</span>
        </div>
      </div>

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}

      <div className="grid gap-4 xl:grid-cols-3">
        {columns.map(({ status, title, icon: Icon, color }) => (
          <section key={status} className={`min-h-[360px] rounded-3xl border p-4 ${color}`}>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold"><Icon className="h-4 w-4" />{title}</div>
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold">{groups[status].length}</span>
            </div>
            <div className="space-y-3">
              {groups[status].map((request) => (
                <button key={request.id} type="button" onClick={() => {
                  setSelected(request);
                  setNote(request.reviewNote || '');
                  setEditMode(false);
                  setFieldError('');
                  setProposedValues(Object.fromEntries(Object.entries(request.requestedData || {}).map(([key, value]) => [
                    key,
                    value !== null && typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value ?? ''),
                  ])));
                  setError('');
                }} className="w-full rounded-2xl border border-white bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{request.requesterName}</p>
                      <p className="mt-1 truncate text-[11px] text-slate-500">#{request.requesterId} · {request.requesterDepartmentName || 'Chưa phân phòng ban'}</p>
                    </div>
                    <FilePenLine className="h-4 w-4 shrink-0 text-blue-500" />
                  </div>
                  <p className="mt-3 line-clamp-2 text-[11px] leading-4 text-slate-500">
                    Thay đổi: {Object.keys(request.requestedData || {}).map((key) => labels[key] || key).join(' · ') || 'Cập nhật hồ sơ'}
                  </p>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500"><FileText className="h-3 w-3" />{request.evidenceFiles?.length || 0} tệp minh chứng</div>
                  <time className="mt-2 block text-[10px] text-slate-400">{new Date(request.createdAt).toLocaleString('vi-VN')}</time>
                </button>
              ))}
              {!loading && !groups[status].length && <div className="py-12 text-center text-xs text-slate-400">Chưa có yêu cầu.</div>}
              {loading && <div className="py-12 text-center text-xs text-slate-400">Đang tải...</div>}
            </div>
          </section>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()} className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-500">Yêu cầu #{selected.id}</p>
                <h3 className="mt-1 text-lg font-bold text-slate-800">{selected.requesterName}</h3>
                <p className="mt-1 text-xs text-slate-500">ID: {selected.requesterId} · {selected.requesterDepartmentName || 'Chưa phân phòng ban'} · {selected.requesterEmail}</p>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><XCircle className="h-5 w-5" /></button>
            </div>

            <div className="mt-5">
              <h4 className="text-xs font-bold text-slate-800">Thông tin đề nghị thay đổi</h4>
              <div className="mt-3 space-y-3">
                {Object.entries(selected.requestedData || {}).map(([key, newValue]) => (
                  <div key={key} className="overflow-hidden rounded-2xl border border-slate-100">
                    <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold text-slate-700">{labels[key] || key}</div>
                    <div className="grid sm:grid-cols-2">
                      <div className="border-b border-slate-100 p-4 sm:border-b-0 sm:border-r">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Thông tin hiện tại</p>
                        <p className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-700">{Object.prototype.hasOwnProperty.call(selected.currentData || {}, key) ? renderValue(selected.currentData?.[key]) : 'Không có dữ liệu đối chiếu (yêu cầu cũ)'}</p>
                      </div>
                      <div className="bg-blue-50/40 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-600">Thông tin đề nghị cập nhật</p>
                        {editMode && selected.status === 'PENDING'
                          ? (newValue !== null && typeof newValue === 'object'
                            ? <textarea aria-label={`Thông tin mới: ${labels[key] || key}`} rows={4} value={proposedValues[key] || ''} onChange={(event) => { setProposedValues((current) => ({ ...current, [key]: event.target.value })); setFieldError(''); }} className="mt-2 w-full rounded-lg border border-blue-200 bg-white p-2 font-mono text-[11px] text-slate-800" />
                            : <input aria-label={`Thông tin mới: ${labels[key] || key}`} type={key === 'dateOfBirth' ? 'date' : 'text'} value={proposedValues[key] || ''} onChange={(event) => { setProposedValues((current) => ({ ...current, [key]: event.target.value })); setFieldError(''); }} className="mt-2 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-xs text-slate-800" />)
                          : <p className="mt-2 whitespace-pre-wrap break-words text-xs font-semibold text-slate-800">{renderValue(newValue)}</p>}
                      </div>
                    </div>
                  </div>
                ))}
                {!Object.keys(selected.requestedData || {}).length && <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Yêu cầu không có trường dữ liệu thay đổi.</p>}
              </div>
            </div>

            <div className="mt-5">
              <h4 className="text-xs font-bold text-slate-800">Tệp minh chứng ({selected.evidenceFiles?.length || 0})</h4>
              <div className="mt-2 space-y-2">
                {(selected.evidenceFiles || []).map((file) => (
                  <div key={file.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <span className="min-w-0 truncate text-xs font-medium text-slate-700">{file.fileName}<span className="ml-2 text-[10px] font-normal text-slate-400">{file.fileSize ? `${(file.fileSize / 1024 / 1024).toFixed(1)} MB` : ''}</span></span>
                    <button type="button" disabled={downloadingId === file.id} onClick={() => void downloadEvidence(file)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-700 shadow-sm disabled:opacity-50"><Download className="h-3.5 w-3.5" />{downloadingId === file.id ? 'Đang tải...' : 'Tải minh chứng'}</button>
                  </div>
                ))}
                {!selected.evidenceFiles?.length && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Nhân viên không đính kèm tệp minh chứng.</p>}
              </div>
            </div>

            {selected.status === 'PENDING' && (
              <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500">{editMode ? 'Bạn có thể chỉnh nội dung đề nghị trước khi đồng ý.' : 'HR có thể chỉnh nội dung đề nghị trước khi phê duyệt.'}</div>
                  <button type="button" onClick={() => { setEditMode((value) => !value); setFieldError(''); }} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-blue-700"><Pencil className="h-3 w-3" />{editMode ? 'Xong chỉnh sửa' : 'Chỉnh nội dung'}</button>
                </div>
                {fieldError && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{fieldError}</p>}
                <label className="text-xs font-semibold text-slate-700">Ghi chú khi từ chối <span className="font-normal text-slate-400">(bắt buộc nếu từ chối)</span>
                  <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Nhập lý do để gửi lại cho người yêu cầu..." className="mt-2 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-400" />
                </label>
                <div className="mt-3 flex justify-end gap-2">
                  <button disabled={saving} onClick={() => void review(false)} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 disabled:opacity-50">Từ chối</button>
                  <button disabled={saving} onClick={() => void review(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" />{saving ? 'Đang xử lý...' : 'Đồng ý phê duyệt'}</button>
                </div>
              </div>
            )}
            {selected.status === 'REJECTED' && <div className="mt-5 rounded-2xl bg-rose-50 p-3 text-xs text-rose-700"><b>Ghi chú từ chối:</b> {selected.reviewNote || 'Không có ghi chú.'}</div>}
          </div>
        </div>
      )}
    </div>
  );
};
