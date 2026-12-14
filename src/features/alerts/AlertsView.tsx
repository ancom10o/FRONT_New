import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Clock3, Edit2, BellRing } from 'lucide-react';
import { taskApi } from '../../services/api/task.api';
import { Task } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { PriorityBadge } from '../../components/common/PriorityBadge';
import { TaskFormModal } from '../tasks/TaskFormModal';
import { TaskFormData } from '../../schema/task.schema';
import { useAuthStore } from '../../store/auth.store';

import { TaskDetailDialog } from '../tasks/TaskDetailDialog';
import { ApiError } from '../../services/api/client';
import { dayDifference, isOpenTask, nearestDeadlineFirst } from '../dashboard/metrics';
import { isFinishedProject } from '../tasks/projectStatus';

export const AlertsView: React.FC = () => {
  const { canEditTask, currentUser } = useAuthStore();
  const [detail, setDetail] = useState<Task | null>(null);
  const [reminders, setReminders] = useState<Record<string, { pending?: boolean; sent?: boolean; text: string }>>({});
  const remind = async (task: Task) => {
    const key = `${task.id}-${task.assigneeId}`;
    if (!task.assigneeId || reminders[key]?.pending || reminders[key]?.sent) return;
    setReminders(prev => ({ ...prev, [key]: { pending: true, text: 'Đang gửi…' } }));
    try {
      const name = await taskApi.remindAssignee(task.id, task.assigneeId);
      setReminders(prev => ({ ...prev, [key]: { sent: true, text: `Đã gửi cho ${name}` } }));
    } catch (error) {
      const text = error instanceof ApiError && [400,404].includes(error.status ?? 0)
        ? 'Kiểm tra lại công việc và người phụ trách. Hãy tải lại trang.'
        : 'Không gửi được thông báo. Hãy thử lại.';
      setReminders(prev => ({ ...prev, [key]: { text } }));
    }
  };
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<'all' | 'overdue' | 'today' | 'soon'>('all');
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const loadTasks = async () => {
    setLoadState('loading');
    try {
      const data = await taskApi.getTasks();
      setTasks(nearestDeadlineFirst(data.filter(task => isOpenTask(task) && !isFinishedProject(task.projectStatus))));
      setLoadState('ready');
    } catch { setLoadState('error'); }
  };
  useEffect(() => { loadTasks(); }, []);
  const overdue = tasks.filter((task) => dayDifference(task.deadline) < 0);
  const today = tasks.filter((task) => dayDifference(task.deadline) === 0);
  const soon = tasks.filter((task) => {
    const days = dayDifference(task.deadline);
    return days > 0 && days <= 7;
  });

  const visibleTasks = useMemo(() => {
    if (filter === 'overdue') return overdue;
    if (filter === 'today') return today;
    if (filter === 'soon') return soon;
    return [...overdue, ...today, ...soon].filter((task, index, items) => items.findIndex((item) => item.id === task.id) === index);
  }, [filter, tasks]);

  const saveTask = async (data: TaskFormData) => {
    if (editingTask) await taskApi.updateTask(editingTask.id, data);
    await loadTasks();
  };

  const alertStyle = (task: Task) => {
    const days = dayDifference(task.deadline);
    if (days < 0) return 'border-red-200 bg-red-50/60';
    if (days === 0) return 'border-amber-200 bg-amber-50/60';
    return 'border-blue-200 bg-blue-50/60';
  };

  if (loadState === 'loading') return <p role="status">Đang tải cảnh báo…</p>;
  if (loadState === 'error') return <p role="alert">Không tải được cảnh báo. <button className="text-blue-600" onClick={() => void loadTasks()}>Thử lại</button></p>;
  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-3">
        {[
          ['Quá hạn', overdue.length, 'text-red-600 bg-red-50 border-red-100', AlertTriangle, () => setFilter('overdue')],
          ['Đến hạn hôm nay', today.length, 'text-amber-600 bg-amber-50 border-amber-100', Clock3, () => setFilter('today')],
          ['Trong 7 ngày tới', soon.length, 'text-blue-600 bg-blue-50 border-blue-100', Calendar, () => setFilter('soon')],
        ].map(([label, value, style, Icon, action]) => (
          <button key={String(label)} onClick={action as () => void} className={`border rounded-3xl p-4 text-left ${style}`}>
            <div className="flex items-center justify-between"><span className="text-xs font-semibold">{String(label)}</span>{React.createElement(Icon as React.ElementType, { className: 'w-5 h-5' })}</div>
            <div className="text-3xl font-bold mt-2">{value as number}</div>
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div><h2 className="text-sm font-bold text-slate-800">Trung tâm cảnh báo công việc</h2></div>
          <button onClick={() => setFilter('all')} className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${filter === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'}`}>Tất cả ({overdue.length + today.length + soon.length})</button>
        </div>
        <div className="bounded-list-region space-y-3 p-4">
          {visibleTasks.map((task) => {
            const days = dayDifference(task.deadline);
            const reminder = reminders[`${task.id}-${task.assigneeId}`];
            return (
              <div key={task.id} className={`relative rounded-2xl border p-4 transition hover:shadow-md flex flex-col lg:flex-row lg:items-center gap-3 ${alertStyle(task)}`}>
                <button type="button" aria-label={`Xem chi tiết ${task.title}`} onClick={() => setDetail(task)}
                  className="absolute inset-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-blue-600" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap"><span className="font-bold text-sm text-slate-800">{task.title}</span><StatusBadge status={task.status} /><PriorityBadge priority={task.priority} /></div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{task.description || 'Không có mô tả'}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-2"><span>Dự án: <b>{task.projectName || '-'}</b></span><span>Phụ trách: <b>{task.assigneeName || 'Chưa phân công'}</b></span><span>Hạn: <b>{task.deadline?.slice(0, 10)}</b></span></div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-xs font-bold ${days < 0 ? 'text-red-600' : days === 0 ? 'text-amber-600' : 'text-blue-600'}`}>{days < 0 ? `Trễ ${Math.abs(days)} ngày` : days === 0 ? 'Hạn hôm nay' : `${days} ngày nữa`}</div>
                  <div className="relative flex w-fit ml-auto justify-end gap-1 mt-2">
                    {currentUser.role === 'ADMIN' && <button type="button"
                      disabled={!task.assigneeId || reminder?.pending || reminder?.sent}
                      title={task.assigneeId ? `Nhắc hạn cho ${task.assigneeName}` : 'Cần phân công trước khi gửi'}
                      onClick={() => void remind(task)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">
                      <BellRing size={14}/>{reminder?.pending ? 'Đang gửi…' : reminder?.sent ? 'Đã gửi' : 'Gửi thông báo'}
                    </button>}
                    {canEditTask() && <button title="Sửa công việc" onClick={() => setEditingTask(task)} className="p-2 rounded-xl bg-white border border-slate-200 hover:text-blue-600"><Edit2 className="w-4 h-4" /></button>}
                  </div>
                  <p role="status" className={`mt-1 max-w-64 text-xs ${reminder?.sent ? 'text-emerald-700' : 'text-red-700'}`}>
                    {!reminder?.pending && reminder?.text}
                  </p>
                </div>
              </div>
            );
          })}
          {!visibleTasks.length && <div className="text-center text-sm text-slate-400 py-16">Không có cảnh báo trong nhóm này.</div>}
        </div>
      </div>
      {detail && <TaskDetailDialog detail={detail} onClose={() => setDetail(null)} onChanged={loadTasks} />}
      <TaskFormModal isOpen={!!editingTask} onClose={() => setEditingTask(null)} onSubmitSuccess={saveTask} initialTask={editingTask} />
    </div>
  );
};
