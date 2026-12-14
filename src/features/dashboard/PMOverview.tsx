import { InsightPreview } from '../dashboard/PerformanceView';
import { completionPercent } from './metrics';
import { formatDate } from '../../components/common/displayLabel';
import React, { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, CircleDot, ClipboardCheck, FolderKanban, ListChecks, ShieldAlert } from 'lucide-react';
import { projectApi } from '../../services/api/project.api';
import { dashboardApi, DashboardOverview } from '../../services/api/dashboard.api';
import { Project } from '../../types';
import { useAuthStore } from '../../store/auth.store';
import { useFilterStore } from '../../store/filter.store';

const statusMeta = {
  PLANNING: { label: 'Lập kế hoạch', color: '#94a3b8' }, ACTIVE: { label: 'Đang thực hiện', color: '#2563eb' },
  FROZEN: { label: 'Tạm khóa', color: '#f59e0b' }, COMPLETED: { label: 'Hoàn thành', color: '#10b981' }, ARCHIVED: { label: 'Lưu trữ', color: '#64748b' },
} as const;

export const PMOverview: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState<DashboardOverview>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const setActiveTab = useAuthStore(s => s.setActiveTab);
  const setFilters = useFilterStore(s => s.setFilters);

  useEffect(() => {
    let active = true;
    Promise.all([projectApi.getProjects(), dashboardApi.getOverview()]).then(([projectData, taskData]) => {
      if (!active) return; setProjects(projectData); setSummary(taskData); setError('');
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Không thể tải dữ liệu quản trị dự án.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const pendingCompletion = projects.filter(item => item.completionStatus === 'PENDING');
  const activeProjects = projects.filter(project => project.status === 'ACTIVE');
  const total = summary?.totalTasks ?? 0;
  const doneTasks = summary?.completedTasks ?? 0;
  const completionRate = completionPercent(doneTasks, total, summary?.cancelledTasks ?? 0);
  const projectStats = useMemo(() => projects.map(project => ({
    project, total: project.totalTasks ?? 0, progress: Math.round(project.progressPercent ?? 0),
    overdue: summary?.projectCounts?.[project.id]?.overdue ?? 0,
    review: summary?.projectCounts?.[project.id]?.review ?? 0,
  })).sort((a,b) => b.overdue - a.overdue || b.review - a.review), [projects,summary]);
  const upcoming = summary?.upcoming ?? [];
  const statusData = Object.entries(statusMeta).map(([status, meta]) => ({ name: meta.label, value: projects.filter(project => project.status === status).length, color: meta.color })).filter(item => item.value);

  const openProjects = (pending = false, projectId?: string) => {
    const store = useFilterStore.getState();
    store.resetFilters();
    store.setPendingProjects(pending);
    if (projectId) useAuthStore.getState().setNotificationTarget({projectId});
    setActiveTab('projects');
  };

  const openTasks = (status?: string, onlyOverdue = false) => {
    setFilters({ searchTerm: '', fromDate: '', toDate: '', projectId: 'ALL', assigneeId: 'ALL', departmentId: 'ALL', priority: 'ALL', taskType: 'ALL', status: status || 'ALL', onlyOverdue });
    setActiveTab('tasks');
  };

  if (loading) return <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">Đang tổng hợp danh mục dự án...</div>;
  if (error) return <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><b>Không thể tải dashboard.</b><p className="mt-1">{error}</p></div>;
  if (!projects.length && !total) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center"><FolderKanban className="mx-auto h-8 w-8 text-slate-300" /><h2 className="mt-3 text-sm font-bold text-slate-700">Chưa có dữ liệu dự án</h2><p className="mt-1 text-xs text-slate-400">Tạo dự án đầu tiên để bắt đầu theo dõi danh mục và tiến độ.</p><button onClick={() => openProjects()} className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">Mở quản lý dự án</button></div>;

  const kpis = [
    { label: 'Tổng dự án', value: projects.length, note: `${activeProjects.length} đang thực hiện`, icon: FolderKanban, tone: 'text-blue-700 bg-blue-50', action: () => openProjects() },
    { label: 'Việc ở dự án chưa kết thúc', value: total, note: `${doneTasks} đã hoàn thành`, icon: ListChecks, tone: 'text-slate-700 bg-slate-100', action: () => openTasks() },
    { label: 'Chờ REVIEW', value: summary?.reviewTasks ?? 0, note: 'Cần Manager hợp lệ xử lý', icon: ClipboardCheck, tone: 'text-violet-700 bg-violet-50', action: () => openTasks('REVIEW') },
    { label: 'Quá hạn', value: summary?.overdueTasks ?? 0, note: 'Không tính việc đã hủy', icon: ShieldAlert, tone: 'text-red-700 bg-red-50', action: () => openTasks(undefined, true) },
    { label: 'Chờ duyệt hoàn thành', value: pendingCompletion.length, note: 'Leader đã gửi ADMIN', icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50', action: () => openProjects(true) },
  ];

  return <div className="space-y-5">
      <InsightPreview area="PROJECTS" />
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{kpis.map(({ label, value, note, icon: Icon, tone, action }) => <button key={label} onClick={action} className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-semibold text-slate-500">{label}</p><strong className="mt-2 block text-2xl text-slate-900">{value}</strong></div><span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon className="h-4 w-4" /></span></div><p className="mt-2 truncate text-[10px] text-slate-400">{note}</p></button>)}</section>

    <section className="grid gap-5 xl:grid-cols-[1.35fr_.85fr]">
      <article className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-900">Tình hình các dự án</h2></div><button onClick={() => openProjects()} className="flex items-center gap-1 text-[11px] font-bold text-blue-600">Tất cả dự án <ArrowRight className="h-3.5 w-3.5" /></button></div><div className="divide-y divide-slate-100">{projectStats.slice(0, 6).map(({ project, total, overdue, review, progress }) => <button key={project.id} onClick={() => openProjects(false, String(project.id))} className="grid w-full gap-3 px-5 py-4 text-left hover:bg-slate-50 sm:grid-cols-[1fr_110px_120px]"><div className="min-w-0"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${overdue ? 'bg-red-500' : review ? 'bg-violet-500' : project.status === 'ACTIVE' ? 'bg-blue-500' : 'bg-slate-400'}`} /><b className="truncate text-xs text-slate-800">{project.name}</b></div><p className="mt-1 truncate pl-4 text-[10px] text-slate-400">{project.leader_name || project.pmName || 'Chưa có Leader'} · {total} công việc</p></div><div><div className="flex justify-between text-[9px] text-slate-400"><span>Tiến độ</span><b className="text-slate-700">{progress}%</b></div><div className="mt-1.5 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} /></div></div><div className="flex items-center justify-end gap-2 text-[9px]"><span className={`rounded-full px-2 py-1 ${overdue ? 'bg-red-50 font-bold text-red-700' : 'bg-slate-50 text-slate-500'}`}>{overdue} quá hạn</span><span className={`rounded-full px-2 py-1 ${review ? 'bg-violet-50 font-bold text-violet-700' : 'bg-slate-50 text-slate-500'}`}>{review} chờ duyệt</span></div></button>)}</div></article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="text-sm font-bold text-slate-900">Trạng thái danh mục</h2><p className="mt-1 text-[11px] text-slate-400">Phân bổ {projects.length} dự án hiện có</p></div><span className="text-xl font-bold text-blue-700">{completionRate}%<small className="ml-1 text-[9px] font-medium text-slate-400">hoàn thành · dự án chưa kết thúc</small></span></div>{statusData.length ? <><div className="relative h-52"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={statusData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3}>{statusData.map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value) => [`${value} dự án`, 'Số lượng']} /></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="text-center"><b className="text-2xl text-slate-900">{projects.length}</b><p className="text-[9px] text-slate-400">Dự án</p></div></div></div><div className="grid grid-cols-2 gap-2">{statusData.map(item => <div key={item.name} className="flex items-center justify-between text-[10px]"><span className="flex items-center gap-1.5 text-slate-500"><i className="h-2 w-2 rounded-full" style={{ background: item.color }} />{item.name}</span><b className="text-slate-700">{item.value}</b></div>)}</div></> : <div className="grid h-52 place-items-center text-xs text-slate-400">Chưa có dữ liệu trạng thái.</div>}</article>
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <article className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-blue-600" /><h2 className="text-sm font-bold text-slate-900">Hạn hoàn thành sắp tới</h2></div><button onClick={() => setActiveTab('timeline')} className="text-[11px] font-bold text-blue-600">Mở Timeline</button></div>{upcoming.length ? <div className="divide-y divide-slate-100">{upcoming.map(task => <button key={task.id} onClick={() => { useAuthStore.getState().setNotificationTarget({taskId: String(task.id)}); openTasks(); }} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50"><span className={`h-2.5 w-2.5 rounded-full ${task.priority === 'URGENT' ? 'bg-red-500' : task.priority === 'HIGH' ? 'bg-amber-500' : task.priority === 'MEDIUM' ? 'bg-blue-500' : 'bg-slate-400'}`} /><div className="min-w-0 flex-1"><b className="block truncate text-xs text-slate-700">{task.title}</b><span className="text-[10px] text-slate-400">{task.projectName} · {task.assigneeName || 'Chưa phân công'}</span></div><time className="text-[10px] font-semibold text-slate-500">{formatDate(task.deadline)}</time></button>)}</div> : <div className="p-10 text-center text-xs text-slate-400"><CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-400" />Không có hạn hoàn thành sắp tới.</div>}</article>

      <article className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-bold text-slate-900">Hàng đợi cần xử lý</h2><p className="mt-1 text-[11px] text-slate-400">Dự án và công việc đang chờ duyệt</p></div><div className="grid gap-3 p-4 sm:grid-cols-2"><button onClick={() => openTasks('REVIEW')} className="rounded-xl border border-violet-100 bg-violet-50 p-4 text-left"><ClipboardCheck className="h-5 w-5 text-violet-600" /><b className="mt-3 block text-2xl text-violet-700">{summary?.reviewTasks ?? 0}</b><span className="text-[10px] font-semibold text-violet-600">Công việc chờ duyệt</span><p className="mt-2 text-[9px] leading-4 text-violet-500">Người quản lý phụ trách duyệt công việc.</p></button><button onClick={() => openProjects(true)} className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-left"><CircleDot className="h-5 w-5 text-emerald-600" /><b className="mt-3 block text-2xl text-emerald-700">{pendingCompletion.length}</b><span className="text-[10px] font-semibold text-emerald-600">Project chờ quyết định</span><p className="mt-2 text-[9px] leading-4 text-emerald-500">Yêu cầu do Project Leader gửi.</p></button></div>{(summary?.overdueTasks ?? 0) > 0 && <button onClick={() => openTasks(undefined, true)} className="mx-4 mb-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-left"><AlertTriangle className="h-5 w-5 text-red-600" /><span className="flex-1 text-[11px] font-semibold text-red-700">{summary?.overdueTasks ?? 0} công việc quá hạn đang ảnh hưởng tiến độ</span><ArrowRight className="h-4 w-4 text-red-500" /></button>}</article>
    </section>
  </div>;
};
