import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { Project, Task, TaskPriority, TaskStatus } from '../../types';
import { taskApi } from '../../services/api/task.api';
import { useAuthStore } from '../../store/auth.store';
import { WorkSphereGantt, GanttScale } from '../../components/gantt/WorkSphereGantt';
import { RescheduleTaskModal } from './RescheduleTaskModal';
import { canManageProject } from '../projects/projectPermissions';
import { addUtcDays, createGanttRange, createProjectGanttRange, parseDateKeyUtc } from '../../components/gantt/ganttGeometry';

const utcToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
};
const rangeFor = (scale: GanttScale, center = utcToday()) => createGanttRange(scale, center);
const monthKey = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

interface Props {
  projects: Project[];
  tasks: Task[];
  project?: Project;
  onOpenTask: (task: Task) => void;
  onOpenProject?: (project: Project) => void;
  onChanged: () => void | Promise<void>;
}

export function TimelineChart({ projects, tasks, project, onOpenTask, onOpenProject, onChanged }: Props) {
  const currentUser = useAuthStore((state) => state.currentUser);
  const [scale, setScale] = useState<GanttScale>('week');
  const [anchor, setAnchor] = useState(() => project?.status === 'COMPLETED' || project?.status === 'ARCHIVED'
    ? parseDateKeyUtc(project.startDate || project.start_date) ?? utcToday() : utcToday());
  const [range, setRange] = useState(() => rangeFor('week'));
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [projectId, setProjectId] = useState('ALL');
  const [status, setStatus] = useState<'ALL' | TaskStatus>('ALL');
  const [assignee, setAssignee] = useState('ALL');
  const [priority, setPriority] = useState<'ALL' | TaskPriority>('ALL');
  const [scheduleTask, setScheduleTask] = useState<Task | null>(null);
  const projectRange = useMemo(() => {
    if (!project) return null;
    const taskDates = tasks.flatMap((task) => [parseDateKeyUtc(task.startDate || task.start_date), parseDateKeyUtc(task.deadline || task.dueDate)]).filter((date): date is Date => date !== null);
    const projectStart = parseDateKeyUtc(project.startDate || project.start_date);
    const projectEnd = parseDateKeyUtc(project.endDate || project.end_date);
    const start = taskDates.reduce<Date | null>((earliest, date) => !earliest || date < earliest ? date : earliest, projectStart);
    const end = taskDates.reduce<Date | null>((latest, date) => !latest || date > latest ? date : latest, projectEnd);
    if (!start || !end) return null;
    const completed = project.status === 'COMPLETED' || project.status === 'ARCHIVED';
    return createProjectGanttRange(scale, start, end < start ? start : end, completed ? undefined : utcToday());
  }, [project, scale, tasks]);
  const visibleRange = projectRange ?? range;

  const canReschedule = (task: Task) => {
    const project = projects.find((item) => String(item.id) === String(task.projectId ?? task.project_id));
    return (project?.status ?? task.projectStatus) !== 'FROZEN' && canManageProject(currentUser, project)
      && (currentUser.role === 'ADMIN' || !['REVIEW', 'DONE', 'CANCELLED'].includes(task.status));
  };
  const assignees = useMemo(
    () => Array.from(new Map(tasks.filter((task) => task.assigneeId).map((task) => [String(task.assigneeId), task.assigneeName || 'Thành viên dự án'])).entries()),
    [tasks],
  );
  const filteredTasks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tasks.filter((task) =>
      (!term || `${task.title} ${task.assigneeName || ''}`.toLowerCase().includes(term)) &&
      (projectId === 'ALL' || String(task.projectId) === projectId) &&
      (status === 'ALL' || task.status === status) &&
      (assignee === 'ALL' || String(task.assigneeId) === assignee) &&
      (priority === 'ALL' || task.priority === priority));
  }, [tasks, search, projectId, status, assignee, priority]);
  const visibleProjectIds = useMemo(() => new Set(filteredTasks.map((task) => String(task.projectId))), [filteredTasks]);
  const filteredProjects = useMemo(() => projects.filter((project) =>
    (projectId === 'ALL' || String(project.id) === projectId) &&
    (!search.trim() || project.name.toLowerCase().includes(search.toLowerCase()) || visibleProjectIds.has(String(project.id)))),
  [projectId, projects, search, visibleProjectIds]);
  const activeFilterCount = [projectId, status, assignee, priority].filter((value) => value !== 'ALL').length;
  const hasFilters = !!search || activeFilterCount > 0;
  const changeScale = (next: GanttScale) => { setScale(next); if (!projectRange) setRange(rangeFor(next, anchor)); };
  const shift = (direction: -1 | 1) => {
    const nextCenter = scale === 'month'
      ? new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + direction * 6, 15))
      : addUtcDays(anchor, direction * (scale === 'week' ? 56 : 21));
    setAnchor(nextCenter);
    if (!projectRange) setRange(createGanttRange(scale, nextCenter));
  };
  const jumpToMonth = (value: string) => {
    if (!/^\d{4}-\d{2}$/.test(value)) return;
    const [year, month] = value.split('-').map(Number);
    const nextAnchor = new Date(Date.UTC(year, month - 1, 15));
    setAnchor(nextAnchor);
    if (!projectRange) setRange(rangeFor(scale, nextAnchor));
  };
  const goToday = () => { const today = utcToday(); setAnchor(today); if (!projectRange) setRange(rangeFor(scale, today)); };
  const resetFilters = () => { setSearch(''); setProjectId('ALL'); setStatus('ALL'); setAssignee('ALL'); setPriority('ALL'); };

  return <div className="relative flex flex-1 min-h-0 flex-col gap-2">
    <section className="relative z-20 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur sm:px-4" aria-label="Thanh công cụ Gantt">
      <div className="flex min-h-10 flex-wrap items-center gap-2">
        <div className="mr-auto hidden min-w-0 xl:block">
          <h2 className="truncate text-sm font-bold text-slate-900">{project?.name ?? 'Gantt tổng Nexora'}</h2>
          <p className="text-[9px] text-slate-400">{filteredTasks.length} công việc{!project && ` · ${filteredProjects.length} dự án`}</p>
        </div>

        {searchOpen || search ? <label className="relative min-w-[190px] flex-1 xl:max-w-[290px]">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm công việc hoặc người phụ trách…" className="h-9 w-full rounded-xl border border-slate-200 pl-9 pr-8 text-[11px] outline-none focus:border-blue-400" />
          <button aria-label="Đóng tìm kiếm" onClick={() => { setSearch(''); setSearchOpen(false); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-3 w-3" /></button>
        </label> : <button onClick={() => setSearchOpen(true)} aria-label="Mở tìm kiếm Công việc" className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><Search className="h-4 w-4" /></button>}

        <div className="relative">
          <button aria-expanded={filtersOpen} onClick={() => setFiltersOpen((value) => !value)} className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[10px] font-bold ${activeFilterCount ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}><SlidersHorizontal className="h-3.5 w-3.5" />Bộ lọc{activeFilterCount > 0 && <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[8px] text-white">{activeFilterCount}</span>}</button>
          {filtersOpen && <div className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
            <div className="mb-3 flex items-center justify-between"><div><h3 className="text-xs font-bold text-slate-800">Bộ lọc nâng cao</h3></div><button aria-label="Đóng bộ lọc" onClick={() => setFiltersOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {!project && <select aria-label="Lọc dự án" value={projectId} onChange={(event) => setProjectId(event.target.value)} className="h-9 rounded-xl border border-slate-200 px-2 text-[10px] text-slate-600"><option value="ALL">Tất cả dự án</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>}
              <select aria-label="Lọc trạng thái" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="h-9 rounded-xl border border-slate-200 px-2 text-[10px] text-slate-600"><option value="ALL">Mọi trạng thái</option><option value="TODO">Cần làm</option><option value="IN_PROGRESS">Đang thực hiện</option><option value="REVIEW">Chờ duyệt</option><option value="DONE">Hoàn thành</option></select>
              <select aria-label="Lọc người phụ trách" value={assignee} onChange={(event) => setAssignee(event.target.value)} className="h-9 rounded-xl border border-slate-200 px-2 text-[10px] text-slate-600"><option value="ALL">Mọi người phụ trách</option>{assignees.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
              <select aria-label="Lọc ưu tiên" value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className="h-9 rounded-xl border border-slate-200 px-2 text-[10px] text-slate-600"><option value="ALL">Mọi ưu tiên</option><option value="LOW">Thấp</option><option value="MEDIUM">Trung bình</option><option value="HIGH">Cao</option><option value="URGENT">Khẩn cấp</option></select>
            </div>
            {hasFilters && <button onClick={resetFilters} className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-blue-600"><RotateCcw className="h-3 w-3" />Xóa toàn bộ bộ lọc</button>}
          </div>}
        </div>

        <label className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-[9px] font-semibold text-slate-400"><span className="hidden sm:inline">Đi đến</span><input aria-label="Chọn tháng và năm" type="month" value={monthKey(anchor)} onChange={(event) => jumpToMonth(event.target.value)} className="w-[112px] bg-transparent text-[10px] font-semibold text-slate-600 outline-none" /></label>
        <div className="flex rounded-xl bg-slate-100 p-1">{(['week', 'month'] as GanttScale[]).map((value) => <button key={value} aria-pressed={scale === value} onClick={() => changeScale(value)} className={`rounded-lg px-2.5 py-1.5 text-[9px] font-bold ${scale === value ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{value === 'week' ? 'Tuần' : 'Tháng'}</button>)}</div>
        <div className="flex items-center gap-1"><button onClick={() => shift(-1)} aria-label="Giai đoạn trước" className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ChevronLeft className="h-4 w-4" /></button><button onClick={goToday} className="h-9 rounded-xl border border-slate-200 px-3 text-[9px] font-bold text-slate-600 hover:bg-slate-50">Hôm nay</button><button onClick={() => shift(1)} aria-label="Giai đoạn sau" className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><ChevronRight className="h-4 w-4" /></button></div>
      </div>
    </section>

    {(!filteredProjects.length || (project && !filteredTasks.length)) ? <div className="grid min-h-0 flex-1 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white text-center"><div><Filter className="mx-auto h-8 w-8 text-slate-200" /><p className="mt-2 text-xs font-semibold text-slate-500">Không có dữ liệu phù hợp bộ lọc.</p>{hasFilters && <button onClick={resetFilters} className="mt-2 text-[10px] font-bold text-blue-600">Xóa bộ lọc</button>}</div></div> : <WorkSphereGantt mode={project ? "project" : "portfolio"} projects={filteredProjects} tasks={filteredTasks} scale={scale} rangeStart={visibleRange.start} rangeEnd={visibleRange.end} focusDate={projectRange ? anchor : undefined} collapsedProjects={collapsed} onToggleProject={(id) => setCollapsed((current) => { const next = new Set(current); next.has(id) ? next.delete(id) : next.add(id); return next; })} onOpenProject={(item) => onOpenProject?.(item)} onOpenTask={onOpenTask} onRescheduleTask={setScheduleTask} canReschedule={canReschedule} />}

    <RescheduleTaskModal task={scheduleTask} onClose={() => setScheduleTask(null)} onSave={async (task, startDate, deadline, reason) => { await taskApi.rescheduleTask(task, startDate, deadline, reason); await onChanged(); }} />
  </div>;
};
