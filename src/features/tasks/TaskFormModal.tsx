import { UserAvatar } from '../../components/common/UserAvatar';
import { confirmAction, confirmDiscard, dateChange, type Change } from '../../components/common/ConfirmDialog';
import { useDialog } from '../../hooks/useDialog';
import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Info, Loader2, Search, Sparkles, X } from 'lucide-react';
import { taskSchema, TaskFormData } from '../../schema/task.schema';
import { Project, Task } from '../../types';
import { taskApi, type AssigneeCapacity } from '../../services/api/task.api';
import { projectApi } from '../../services/api/project.api';
import { isFinishedProject } from './projectStatus';
import { projectMemberApi, ProjectMember } from '../../services/api/project-member.api';
import { aiApi, TaskRecommendation } from '../../services/api/ai.api';

interface Props { isOpen: boolean; onClose: () => void; onSubmitSuccess: (data: TaskFormData, isEditing: boolean) => Promise<void> | void; initialTask?: Task | null; currentProject?: Pick<Project, 'id' | 'name'>; }
const today = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
};

function CapacityPreview({ userId, workload, taskId }: {
  userId: number;
  workload: NonNullable<TaskFormData['workload']>;
  taskId?: Task['id'];
}) {
  const placeholder = React.useRef<HTMLSpanElement>(null);
  const [capacity, setCapacity] = useState<AssigneeCapacity | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const load = () => taskApi.checkAssigneeCapacity(userId, workload, taskId)
      .then(result => { if (active) setCapacity(result); })
      .catch(() => { if (active) setFailed(true); });
    // Fetch visible rows and the next few rows as the user scrolls.
    const node = placeholder.current;
    const list = node?.closest('[role="group"]');
    let observer: IntersectionObserver | undefined;
    if (node && list && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(entries => {
        if (!active || !entries.some(entry => entry.isIntersecting)) return;
        observer?.disconnect();
        void load();
      }, { root: list, rootMargin: '140px 0px' });
      observer.observe(node);
    } else void load();
    return () => { active = false; observer?.disconnect(); };
  }, [userId, workload, taskId]);

  if (!capacity) return <span ref={placeholder} role="status" className="mt-1 block text-[11px] text-slate-600">
    {failed ? 'Chưa lấy được tải dự kiến. Hệ thống sẽ kiểm tra lại khi lưu.' : 'Đang kiểm tra tải…'}
  </span>;
  const projected = capacity.currentLoadUnits + capacity.addedLoadUnits;
  const remaining = capacity.capacityUnits - projected;
  return <span role="status" className={`mt-1 block text-[11px] font-semibold ${remaining < 0 ? 'text-red-700' : remaining === 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
    Tải dự kiến sau khi giao: {projected}/{capacity.capacityUnits} · {remaining < 0
      ? `Vượt tải ${-remaining} đơn vị` : remaining === 0 ? 'Đủ tải' : `Còn ${remaining} đơn vị`}
  </span>;
}

export const TaskFormModal: React.FC<Props> = ({ isOpen, onClose, onSubmitSuccess, initialTask, currentProject }) => {
  const contextId = currentProject?.id ?? initialTask?.projectId ?? initialTask?.project_id;
  const fixedProjectId = contextId == null ? '' : String(contextId);
  const fixedProjectName = currentProject?.name || initialTask?.projectName || initialTask?.project_name || 'Dự án của công việc';
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [showAssigneeResults, setShowAssigneeResults] = useState(false);
  const recommendationRequest = React.useRef(0);
  const [recommendations, setRecommendations] = useState<TaskRecommendation | null>(null);
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [recommendationError, setRecommendationError] = useState('');
  const { register, handleSubmit, watch, reset, setValue, formState: { errors, isSubmitting, isDirty } } = useForm<TaskFormData>({
    resolver: zodResolver(taskSchema),
    defaultValues: { title: '', description: '', workload: 'MEDIUM', projectId: fixedProjectId, assigneeId: '', followerIds: [], dependencyIds: [], priority: 'MEDIUM', startDate: today(), dueDate: today() },
  });
  const requestClose = async () => {
    if (isSubmitting) return;
    if (!isDirty || await confirmDiscard()) onClose();
  };
  const dialogRef = useDialog(isOpen, requestClose);
  useEffect(() => {
    if (!isOpen || fixedProjectId) return;
    let active = true;
    setLoadError('');
    projectApi.getProjects().then((items) => {
      if (active) setProjects(items.filter((project) =>
        project.status !== 'FROZEN' && !isFinishedProject(project.status)));
    }).catch((error) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Không tải được dự án.');
    });
    return () => { active = false; };
  }, [isOpen, fixedProjectId]);
  useEffect(() => {
    setSubmitError('');
    setShowAssigneeResults(false);
    reset(initialTask ? {
      title: initialTask.title, description: initialTask.description || '', projectId: fixedProjectId,
      assigneeId: (initialTask.assigneeId ?? initialTask.assignee_id) ? String(initialTask.assigneeId ?? initialTask.assignee_id) : '',
      followerIds: (initialTask.followerIds ?? initialTask.follower_ids ?? []).map(String), dependencyIds: (initialTask.dependencyIds ?? []).map(String),
      priority: initialTask.priority, workload: initialTask.workload || 'MEDIUM', startDate: String(initialTask.startDate ?? initialTask.start_date ?? '').slice(0, 10), dueDate: String(initialTask.dueDate ?? initialTask.deadline ?? '').slice(0, 10),
    } : { title: '', description: '', workload: 'MEDIUM', projectId: fixedProjectId, assigneeId: '', followerIds: [], dependencyIds: [], priority: 'MEDIUM', startDate: today(), dueDate: today() });
  }, [initialTask, fixedProjectId, isOpen, reset]);
  const projectId = watch('projectId');
  const assigneeId = watch('assigneeId');
  useEffect(() => {
    let active = true;
    setMembers([]);
    if (!isOpen || !projectId) return;
    setLoadError('');
    projectMemberApi.getMembers(projectId).then((m) => {
      if (active) setMembers(m);
    }).catch((e) => { if (active) setLoadError(e instanceof Error ? e.message : 'Không tải được thành viên dự án.'); });
    return () => { active = false; };
  }, [isOpen, projectId, initialTask?.id]);
  const workload = watch('workload');
  const title = watch('title');
  const description = watch('description');
  useEffect(() => {
    recommendationRequest.current++;
    setRecommendations(null);
    setRecommendationError('');
    setRecommendationLoading(false);
    return () => { recommendationRequest.current++; };
  }, [isOpen, initialTask?.id, projectId, title, description, workload]);
  useEffect(() => {
    setAssigneeSearch('');
    setDepartmentFilter('ALL');
  }, [isOpen, projectId]);
  const availableDepartments = useMemo(() => Array.from(new Map(members.filter(member => member.departmentApplicable !== false).map((member) => [
    String(member.departmentId ?? ''), member.departmentName || 'Chưa có phòng ban',
  ]))), [members]);
  const matchingMembers = useMemo(() => {
    const term = assigneeSearch.trim().toLocaleLowerCase('vi');
    return members.filter((member) =>
      (departmentFilter === 'ALL' || (member.departmentApplicable !== false && String(member.departmentId ?? '') === departmentFilter))
      && (!term || `${member.fullName} ${member.email} ${member.departmentName || ''}`.toLocaleLowerCase('vi').includes(term)),
    );
  }, [assigneeSearch, departmentFilter, members]);
  const selectedAssignee = members.find((member) => String(member.userId) === String(assigneeId));
  const getRecommendations = async () => {
    const title = watch('title').trim();
    if (!title) { setRecommendationError('Nhập tiêu đề task trước khi gợi ý.'); return; }
    const selectedProjectId = watch('projectId');
    if (!selectedProjectId) { setRecommendationError('Chọn dự án trước khi gợi ý người phụ trách.'); return; }
    setRecommendationLoading(true); setRecommendationError(''); setRecommendations(null);
    const request = ++recommendationRequest.current;
    try {
      const result = await aiApi.recommendTaskAssignees({ projectId: selectedProjectId, excludeTaskId: initialTask?.id, title, description, workload });
      if (request === recommendationRequest.current) setRecommendations(result);
    }
    catch (error) { if (request === recommendationRequest.current) setRecommendationError(error instanceof Error ? error.message : 'Không tải được gợi ý nhân sự.'); }
    finally { if (request === recommendationRequest.current) setRecommendationLoading(false); }
  };
  if (!isOpen) return null;
  const submit = async (data: TaskFormData) => {
    setSubmitError('');
    try {
      await onSubmitSuccess(data, !!initialTask); onClose();
    } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Không thể lưu công việc.'); }
  };
  const submitWithCapacityCheck = async (data: TaskFormData) => {
    setSubmitError('');
    try {
      const changes: Change[] = [];
      if (initialTask) {
        const oldAssignee = String(initialTask.assigneeId ?? initialTask.assignee_id ?? '');
        if (oldAssignee !== (data.assigneeId || '')) {
          changes.push(['Người phụ trách', initialTask.assigneeName || oldAssignee || 'Chưa phân công',
            selectedAssignee?.fullName || data.assigneeId || 'Chưa phân công']);
        }
        changes.push(
          ...dateChange('Ngày bắt đầu', initialTask.startDate ?? initialTask.start_date, data.startDate),
          ...dateChange('Hạn hoàn thành', initialTask.dueDate ?? initialTask.deadline, data.dueDate),
        );
      }
      const warning = data.assigneeId
        ? await taskApi.checkAssigneeCapacity(Number(data.assigneeId), data.workload, initialTask?.id)
        : null;
      const overloaded = warning?.exceedsCapacity;
      if ((overloaded || changes.length) && !await confirmAction({
        title: overloaded ? 'Xác nhận giao công việc vượt tải' : 'Cập nhật công việc?',
        subject: data.title, changes, tone: overloaded || changes.some(([label]) => label !== 'Người phụ trách') ? 'amber' : 'blue',
        message: overloaded ? warning.message : undefined,
        action: overloaded ? 'Vẫn giao công việc' : 'Lưu thay đổi',
      })) return;
      await submit(data);
    } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Không thể kiểm tra sức chứa nhân viên.'); }
  };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={initialTask ? "Chỉnh sửa công việc" : "Tạo công việc"} className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white p-6 shadow-2xl">
      <div className="flex shrink-0 items-start justify-between border-b border-slate-100 pb-4"><div><h3 className="text-base font-bold text-slate-900">{initialTask ? 'Chỉnh sửa công việc' : 'Tạo công việc'}</h3></div><button type="button" aria-label="Đóng" onClick={requestClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div>
      <form onSubmit={handleSubmit(submitWithCapacityCheck)} className="flex min-h-0 flex-col gap-3 pt-3">
        <div className="popup-body space-y-4">
        {(loadError || submitError) && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">{submitError || loadError}</div>}
        {!initialTask && <div className="flex gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800"><Info className="h-4 w-4 shrink-0"/>Công việc mới sẽ xuất hiện trong cột Cần làm.</div>}
        <div><label className="mb-1 block text-xs font-semibold text-slate-700">Tiêu đề <span className="text-red-500">*</span></label><input {...register('title')} maxLength={150} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-500" placeholder="Kết quả công việc cần hoàn thành"/>{errors.title && <p className="mt-1 text-[11px] text-red-600">{errors.title.message}</p>}</div>
        <div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-1 block text-xs font-semibold text-slate-700">Dự án <span className="text-red-500">*</span></label>{fixedProjectId ? (
          <>
            <input type="hidden" {...register('projectId')} />
            <input aria-label="Dự án" readOnly value={fixedProjectName} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" />
          </>
        ) : <select aria-label="Dự án" {...register('projectId', { onChange: () => setValue('assigneeId', '', { shouldDirty: true }) })} value={projectId || ''} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm disabled:opacity-60"><option value="">Chọn dự án</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}{errors.projectId && <p className="mt-1 text-[11px] text-red-600">{errors.projectId.message}</p>}</div><div><label className="mb-1 block text-xs font-semibold text-slate-700">Ưu tiên <span className="text-red-500">*</span></label><select {...register('priority')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"><option value="LOW">Thấp</option><option value="MEDIUM">Trung bình</option><option value="HIGH">Cao</option><option value="URGENT">Khẩn cấp</option></select></div></div>
        <div><label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả <span className="font-normal text-slate-400">(tùy chọn)</span></label><textarea {...register('description')} maxLength={500} rows={3} className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm" placeholder="Phạm vi, đầu ra và tiêu chí nghiệm thu..."/>{errors.description && <p className="mt-1 text-[11px] text-red-600">{errors.description.message}</p>}</div>
        <div className="grid gap-4 sm:grid-cols-3"><div><label className="mb-1 block text-xs font-semibold text-slate-700">Khối lượng <span className="text-red-500">*</span></label><select {...register('workload')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"><option value="LOW">Thấp</option><option value="MEDIUM">Trung bình</option><option value="HIGH">Cao</option></select>{errors.workload && <p className="mt-1 text-[11px] text-red-600">{errors.workload.message}</p>}</div><div><label className="mb-1 block text-xs font-semibold text-slate-700">Ngày bắt đầu <span className="text-red-500">*</span></label><input type="date" {...register('startDate')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"/>{errors.startDate && <p className="mt-1 text-[11px] text-red-600">{errors.startDate.message}</p>}</div><div><label className="mb-1 block text-xs font-semibold text-slate-700">Hạn hoàn thành <span className="text-red-500">*</span></label><input type="date" {...register('dueDate')} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"/>{errors.dueDate && <p className="mt-1 text-[11px] text-red-600">{errors.dueDate.message}</p>}</div></div>
        <div><div className="mb-1 flex items-center justify-between"><label className="block text-xs font-semibold text-slate-700">Người phụ trách</label><button type="button" onClick={() => void getRecommendations()} disabled={recommendationLoading || isSubmitting} className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[10px] font-bold text-violet-700 disabled:opacity-50"><Sparkles className="h-3.5 w-3.5"/>{recommendationLoading ? "Đang phân tích..." : "Gợi ý người phù hợp"}</button></div>{recommendationError && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-[10px] text-red-700">{recommendationError}</p>}{recommendations && <div className="mb-3 rounded-xl border border-violet-100 bg-white p-3"><div className="flex items-center justify-between"><b className="text-xs text-slate-800">Nhân sự phù hợp nhất</b><button type="button" onClick={() => setRecommendations(null)} className="text-[10px] text-slate-400">Ẩn</button></div><div className="mt-1 text-[9px] text-slate-500">Tiêu chí: {[...recommendations.criteria.requiredSkills, ...recommendations.criteria.preferredSkills, ...recommendations.criteria.relatedExperience, ...recommendations.criteria.languages].join(", ") || "Chưa trích xuất được tiêu chí cụ thể"}</div>{recommendations.criteria.needsConfirmation && <p className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-[9px] text-amber-800">Cần xác nhận: {recommendations.criteria.confirmationReasons.join("; ") || "Có tiêu chí suy ra từ mô tả task."}</p>}<div className="mt-2 max-h-64 space-y-2 overflow-y-auto">{recommendations.candidates.filter((candidate) => candidate.score > 0).map((candidate, index) => <div key={candidate.userId} className="flex items-start gap-2 rounded-lg border border-slate-100 p-2"><div className="min-w-0 flex-1"><div className="flex items-center gap-1.5"><b className="truncate text-[11px] text-slate-800">{index + 1}. {candidate.fullName}</b><span className="shrink-0 rounded bg-violet-50 px-1.5 py-0.5 text-[9px] font-bold text-violet-700">{candidate.score}%</span></div><div className="mt-0.5 text-[9px] text-slate-400">{candidate.departmentName || "Chưa có phòng ban"} · {candidate.openTasks} công việc mở · Tải sau khi giao {candidate.projectedLoadUnits}/{candidate.capacityUnits}{candidate.exceedsCapacity && <span className="ml-1 font-semibold text-amber-700">Vượt tải</span>}</div>{candidate.reasons.length > 0 && candidate.score > 0 && <p className="mt-1 text-[10px] text-emerald-700"><span className="font-semibold">Lý do gợi ý:</span> {candidate.reasons.slice(0, 3).map((reason) => reason.replace(/^(Kỹ năng phù hợp|Kỹ năng ưu tiên|Kinh nghiệm liên quan|Ngôn ngữ phù hợp|Cấp độ phù hợp):\s*/, "")).join(" · ")}</p>}</div><button type="button" onClick={() => { setValue("assigneeId", String(candidate.userId), { shouldDirty: true, shouldValidate: true }); setAssigneeSearch(''); setShowAssigneeResults(false); }} className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[9px] font-bold text-white">Chọn</button></div>)}{!recommendations.candidates.some((candidate) => candidate.score > 0) && <p className="py-3 text-center text-[10px] text-slate-400">Chưa có thành viên dự án nào khớp tiêu chí đã tìm.</p>}</div><p className="mt-2 text-[9px] text-slate-400">Điểm chuyên môn và tải công việc được hiển thị riêng. Hệ thống không tự giao công việc.</p></div>}<div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex flex-col gap-2 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"/><input value={assigneeSearch} onFocus={() => setShowAssigneeResults(true)} onChange={(event) => { setAssigneeSearch(event.target.value); setShowAssigneeResults(true); }} placeholder="Tìm tên hoặc email thành viên dự án..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500" /></label><select value={departmentFilter} onChange={(event) => { setDepartmentFilter(event.target.value); setShowAssigneeResults(true); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">Tất cả phòng ban</option>{availableDepartments.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>
          {showAssigneeResults && (
            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-1">
              {matchingMembers.length > 0 ? (
                <>
                  <p className="px-3 py-1 text-[11px] text-slate-500" role="status">
                    {matchingMembers.length} / {members.length} thành viên dự án
                  </p>
                  <div role="group" aria-label="Chọn người phụ trách" className="max-h-48 overflow-y-auto">
                    {matchingMembers.map((member) => (
                      <button key={member.userId} type="button" onClick={() => {
                        setValue('assigneeId', String(member.userId), { shouldDirty: true });
                        setAssigneeSearch('');
                        setShowAssigneeResults(false);
                      }} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-blue-50">
                        <span className="flex min-w-0 items-center gap-2">
                          <UserAvatar id={member.userId} name={member.fullName} className="h-7 w-7 bg-blue-100 text-xs text-blue-700"/>
                          <span className="min-w-0">
                            <b className="block truncate text-xs text-slate-700">{member.fullName}</b>
                            <span className="block truncate text-[10px] text-slate-400">{member.departmentApplicable !== false && <>{member.departmentName || 'Chưa có phòng ban'} · </>}{member.email}</span>
                            {workload && <CapacityPreview key={`${member.userId}-${workload}-${initialTask?.id}`}
                              userId={Number(member.userId)} workload={workload} taskId={initialTask?.id} />}
                          </span>
                        </span>
                        <span className="text-[10px] font-semibold text-blue-600">Chọn</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="px-3 py-4 text-center text-[11px] text-slate-400">Không tìm thấy thành viên phù hợp.</p>
              )}
            </div>
          )}
          {selectedAssignee ? <div className="mt-2 flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50 px-3 py-2"><span className="text-xs text-blue-800">Đã chọn: <b>{selectedAssignee.fullName}</b>{selectedAssignee.departmentApplicable !== false && <> · {selectedAssignee.departmentName || 'Chưa có phòng ban'}</>}
            {workload && <CapacityPreview key={`${assigneeId}-${workload}-${initialTask?.id}`}
              userId={Number(selectedAssignee.userId)} workload={workload} taskId={initialTask?.id} />}
          </span><button type="button" onClick={() => setValue('assigneeId', '', { shouldDirty: true })} className="text-[10px] font-semibold text-red-500">Bỏ chọn</button></div> : <p className="mt-2 text-[10px] text-slate-400">Có thể phân công sau khi tạo công việc.</p>}</div></div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={requestClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600">Hủy</button><button disabled={isSubmitting || !!loadError} className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50">{isSubmitting && <Loader2 className="h-4 w-4 animate-spin"/>}{initialTask ? 'Lưu thay đổi' : 'Tạo công việc'}</button></div>
      </form>
    </div>
  </div>;
};

