import { rowAction } from '../../components/common/rowAction';
import { confirmDeleteTask } from '../../components/common/ConfirmDialog';
import { useDialog } from '../../hooks/useDialog';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFilterStore } from '../../store/filter.store';
import { useAuthStore } from '../../store/auth.store';
import { useGetTasks, useCreateTask, useUpdateTask, useDeleteTask, useReassignTask } from '../../hooks/useTasks';
import { StatusBadge } from '../../components/common/StatusBadge';
import { PriorityBadge } from '../../components/common/PriorityBadge';
import { EmptyState } from '../../components/common/EmptyState';
import { SkeletonTable } from '../../components/common/SkeletonTable';
import { Eye, Plus, UserCheck, Edit2, Trash2, Search, SlidersHorizontal } from 'lucide-react';
import { Task } from '../../types';
import { TaskFormModal } from './TaskFormModal';
import { nearestDeadlineFirst } from '../dashboard/metrics';
import { isFinishedProject } from './projectStatus';
import { ReassignTaskModal } from './ReassignTaskModal';
import { TaskFormData } from '../../schema/task.schema';
import { TaskWorkflowPanel } from './TaskWorkflowPanel';

export const TaskList: React.FC = () => {
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const { filters } = useFilterStore();
  const { currentUser, notificationTarget, setNotificationTarget } = useAuthStore();
  const isEmployee = currentUser.role === 'EMPLOYEE';
  const [taskFilters] = useState(() => ({ ...filters, status: 'ALL', onlyOverdue: false }));
  const { tasks: allTasks, isLoading, error, refetch } = useGetTasks(taskFilters, isEmployee || currentUser.role === 'MANAGER');
  const tasks = useMemo(() => currentUser.role === 'ADMIN'
    ? allTasks.filter((task) => !isFinishedProject(task.projectStatus))
    : allTasks, [allTasks, currentUser.role]);
  const { createTask } = useCreateTask();
  const { updateTask } = useUpdateTask();
  const { deleteTask, isDeleting } = useDeleteTask();
  const { reassignTask } = useReassignTask();

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [reassigningTask, setReassigningTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const dialogRef = useDialog(!!detailTask, () => setDetailTask(null));
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(currentUser.role === 'ADMIN' ? filters.status || 'ALL' : 'ALL');
  const [priority, setPriority] = useState('ALL');
  const [projectId, setProjectId] = useState('ALL');
  const [onlyOverdue, setOnlyOverdue] = useState(currentUser.role === 'ADMIN' && !!filters.onlyOverdue);
  useEffect(() => {
    // The dashboard passes an initial selection. Subsequent changes belong to this list.
    if (filters.onlyOverdue || filters.status !== 'ALL') {
      useFilterStore.getState().setFilters({ onlyOverdue: false, status: 'ALL' });
    }
  }, [filters.onlyOverdue, filters.status]);
  useEffect(() => { if (detailTask && detailScrollRef.current) detailScrollRef.current.scrollTop = 0; }, [detailTask]);
  useEffect(() => {
    if (!notificationTarget?.taskId || isLoading) return;
    const task = tasks.find((item) => String(item.id) === notificationTarget.taskId);
    if (task) setDetailTask(task);
    setNotificationTarget(null);
  }, [notificationTarget, tasks, isLoading, setNotificationTarget]);
  useEffect(() => {
    if (!detailTask) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [detailTask]);

  const handleOpenCreate = () => {
    setEditingTask(null);
    setIsTaskModalOpen(true);
  };

  const handleOpenEdit = (task: Task) => {
    setEditingTask(task);
    setIsTaskModalOpen(true);
  };

  const handleSaveTask = async (data: TaskFormData, isEditing: boolean) => {
    if (isEditing && editingTask) {
      await updateTask(editingTask.id, data);
    } else {
      await createTask(data);
    }
    await refetch();
  };

  const handleDeleteTask = async (task: Task) => {
    if (await confirmDeleteTask(task.title)) {
      await deleteTask(task.id);
      refetch();
    }
  };

  const handleReassign = async (taskId: number | string, newAssigneeId: string, reason: string) => {
    await reassignTask({
      taskId: String(taskId),
      newAssigneeId,
      reason,
    });
    refetch();
  };

  const isProjectOperator = (task: Task) => currentUser.role === 'ADMIN' && task.projectStatus !== 'FROZEN';
  const getProgress = (task: Task) => task.progressPercent ?? task.progress_percent ?? 0;
  const formatDate = (value?: string) => {
    const date = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : 'Chưa cập nhật';
  };
  const hasAnyAction = true;
  const projects = [...new Map(tasks.map((task) => [String(task.projectId), { id: String(task.projectId), name: task.projectName || 'Dự án' }])).values()];
  const scopedTasks = tasks.filter((task) => `${task.title} ${task.assigneeName || ''} ${task.projectName || ''}`.toLowerCase().includes(search.toLowerCase()))
    .filter((task) => priority === 'ALL' || task.priority === priority)
    .filter((task) => projectId === 'ALL' || String(task.projectId) === projectId);
  const matches = (task: Task, state: string, late: boolean) =>
    (state === 'ALL' || task.status === state) && (!late || (task.overdueDays || 0) > 0);
  const visibleTasks = nearestDeadlineFirst(scopedTasks.filter(task => matches(task, status, onlyOverdue)));
  const cards = [
    { label: 'Tất cả công việc', state: 'ALL', late: false, style: 'bg-slate-50 text-slate-800' },
    { label: 'Đang thực hiện', state: 'IN_PROGRESS', late: false, style: 'bg-blue-50 text-blue-600' },
    { label: 'Chờ duyệt', state: 'REVIEW', late: false, style: 'bg-violet-50 text-violet-600' },
    { label: 'Quá hạn', state: 'ALL', late: true, style: 'bg-red-50 text-red-600' },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden rounded-3xl border border-slate-100 bg-white/90 p-5 shadow-sm">
      <div className="flex shrink-0 flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-bold text-slate-800">{isEmployee || currentUser.role === 'MANAGER' ? 'Công việc của tôi' : 'Bảng công việc'}</h2>
          <p className="text-xs text-slate-400 mt-0.5">Trạng thái và tiến độ lấy từ tiến độ thực hiện và phê duyệt; mở chi tiết để thao tác đúng quy trình.</p>
        </div>
        <div className="flex items-center gap-2">
          {currentUser.role === 'ADMIN' && (
            <button
              onClick={handleOpenCreate}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Giao việc mới
            </button>
          )}
        </div>
      </div>

      <div className="grid shrink-0 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_repeat(4,auto)]">
        <label className="relative"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm công việc, dự án, assignee..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400"/></label>
        <select aria-label="Lọc trạng thái" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">Mọi trạng thái</option><option value="TODO">Cần làm</option><option value="IN_PROGRESS">Đang làm</option><option value="REVIEW">Chờ duyệt</option><option value="DONE">Hoàn thành</option></select>
        <select aria-label="Lọc ưu tiên" value={priority} onChange={(e) => setPriority(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">Mọi ưu tiên</option><option value="URGENT">Khẩn cấp</option><option value="HIGH">Cao</option><option value="MEDIUM">Trung bình</option><option value="LOW">Thấp</option></select>
        <select aria-label="Lọc dự án" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"><option value="ALL">Mọi dự án</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={onlyOverdue} onChange={(e) => setOnlyOverdue(e.target.checked)}/><SlidersHorizontal className="h-3.5 w-3.5"/>Chỉ quá hạn</label>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(({ label, state, late, style }) => {
          const selected = status === state && onlyOverdue === late;
          const count = scopedTasks.filter(task => matches(task, state, late)).length;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setStatus(selected ? 'ALL' : state);
                setOnlyOverdue(!selected && late);
              }}
              className={`rounded-2xl p-3 text-left transition hover:shadow-md focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${style} ${selected ? 'ring-2 ring-blue-600 shadow-sm' : 'hover:ring-1 hover:ring-blue-300'}`}
            >
              <span className="block text-xl font-bold">{count}</span>
              <span className="mt-1 block text-[11px] text-slate-600">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-2">
        <span className="text-xs font-semibold text-blue-600">
          {visibleTasks.length} việc
        </span>
        <div className="flex items-center gap-1 text-slate-400">
          <span className="text-[10px]">Ưu tiên hạn chót gần nhất</span>
        </div>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={7} />
      ) : error ? <div role="alert" className="p-5 text-sm text-slate-700">{error} <button type="button" onClick={() => void refetch()} className="font-semibold text-blue-700">Thử lại</button></div> : visibleTasks.length === 0 ? (
        <EmptyState
          title={tasks.length ? 'Không tìm thấy công việc phù hợp' : isEmployee ? 'Bạn chưa được giao công việc nào' : 'Không tìm thấy công việc'}
          description={tasks.length ? 'Thử từ khóa khác hoặc bỏ bớt bộ lọc.' : isEmployee ? 'Các công việc được giao cho bạn sẽ xuất hiện tại đây.' : 'Vui lòng thử điều chỉnh lại bộ lọc.'}
          actionText={undefined}
          onAction={undefined}
        />
      ) : (
        <div className="bounded-list-region">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-slate-100 text-slate-400 font-medium">
                <th className="pb-3 font-semibold">Công việc</th>
                <th className="pb-3 font-semibold">Dự án</th>
                <th className="pb-3 font-semibold">Người phụ trách</th>
                <th className="pb-3 font-semibold">Phòng ban</th>
                <th className="pb-3 font-semibold">Trạng thái</th>
                <th className="pb-3 font-semibold min-w-32">Tiến độ</th>
                <th className="pb-3 font-semibold">Ưu tiên</th>
                <th className="pb-3 font-semibold">Hạn chót</th>
                {hasAnyAction && <th className="pb-3 font-semibold text-center w-28">Hành động</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {visibleTasks.map((t) => (
                <tr key={t.id} {...rowAction(`Mở công việc ${t.title}`, () => setDetailTask(t))} className="cursor-pointer focus-visible:outline-blue-500 hover:bg-slate-50/80 transition group">
                  <td className="py-3 pr-3">
                    <div className="font-bold text-slate-800">{t.title}</div>
                    <div className="text-[11px] text-slate-400">{t.description}</div>
                  </td>
                  <td className="py-3 pr-3 text-slate-600 font-medium">{t.projectName}</td>
                  <td className="py-3 pr-3 font-semibold text-slate-700">{t.assigneeName}</td>
                  <td className="py-3 pr-3 text-slate-500">{t.departmentName}</td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1"><StatusBadge status={t.status} />{(t.overdueDays || 0) > 0 && <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-600">Quá hạn</span>}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <button type="button" onClick={() => setDetailTask(t)} className="min-w-28 text-left group" aria-label={`Mở chi tiết công việc ${t.title}`}><div className="mb-1 flex items-center justify-between text-[10px]"><span className="text-slate-400 group-hover:text-blue-600">Việc cần kiểm tra</span><span className="font-bold text-slate-700">{getProgress(t)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" style={{ width: `${getProgress(t)}%` }} /></div></button>
                  </td>
                  <td className="py-3 pr-3">
                    <PriorityBadge priority={t.priority} />
                    <div className="mt-1 text-[10px] text-violet-700">Khối lượng: {t.workload ? { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao' }[t.workload] : 'Chưa cập nhật'}</div>
                  </td>
                  <td className="py-3 text-slate-500 whitespace-nowrap">{formatDate(t.deadline || t.dueDate)}</td>
                  {hasAnyAction && (
                    <td className="py-3 text-center">
                      <div className="flex items-center justify-center gap-1 opacity-80 group-hover:opacity-100">
                        <button type="button" onClick={() => setDetailTask(t)} title="Việc cần kiểm tra, người theo dõi và phê duyệt" className="p-1 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-lg"><Eye className="w-3.5 h-3.5" /></button>
                        {isProjectOperator(t) && (currentUser.role === 'ADMIN' || (t.status !== 'DONE' && t.status !== 'REVIEW')) && (
                          <button
                            onClick={() => handleOpenEdit(t)}
                            title="Chỉnh sửa công việc"
                            className="p-1 hover:bg-slate-200 text-slate-500 hover:text-blue-600 rounded-lg transition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isProjectOperator(t) && (currentUser.role === 'ADMIN' || (t.status !== 'DONE' && t.status !== 'REVIEW')) && (
                          <button
                            onClick={() => setReassigningTask(t)}
                            title="Đổi người phụ trách chính"
                            className="p-1 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-lg transition"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isProjectOperator(t) && (currentUser.role === 'ADMIN' || t.status !== 'DONE') && (
                          <button
                            disabled={isDeleting}
                            onClick={() => handleDeleteTask(t)}
                            title="Xóa công việc (Admin/Manager)"
                            className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        onSubmitSuccess={handleSaveTask}
        initialTask={editingTask}
      />

      <ReassignTaskModal
        isOpen={!!reassigningTask}
        task={reassigningTask}
        onClose={() => setReassigningTask(null)}
        onReassignSuccess={handleReassign}
      />

      {detailTask && <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-slate-900/40 p-3 sm:p-6" onClick={() => setDetailTask(null)}><div onClick={(event) => event.stopPropagation()} ref={dialogRef} role="dialog" aria-modal="true" aria-label="Chi tiết công việc" className="popup-panel max-h-full w-full max-w-5xl rounded-3xl bg-white p-6 shadow-2xl"><div className="mb-3 flex justify-end"><button onClick={() => setDetailTask(null)} className="text-xl text-slate-400" aria-label="Đóng">×</button></div><div className="popup-body" ref={detailScrollRef}><TaskWorkflowPanel taskId={detailTask.id} taskData={detailTask} onChanged={refetch} /></div></div></div>}
    </div>
  );
};
