import React, { useEffect, useLayoutEffect, useRef, useMemo, useState } from 'react';
import { taskApi } from '../../services/api/task.api';
import { Task } from '../../types';
import { TaskDetailDialog } from '../tasks/TaskDetailDialog';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronDown, CheckCircle2 } from 'lucide-react';
import { projectApi } from '../../services/api/project.api';

import { dateKey, dayDifference } from '../dashboard/metrics';

const meta = {
  TODO: {label:'Chưa bắt đầu', color:'#94a3b8'},
  IN_PROGRESS: {label:'Đang làm', color:'#2563eb'},
  REVIEW: {label:'Chờ duyệt', color:'#8b5cf6'},
  DONE: {label:'Hoàn thành', color:'#059669'},
  LATE: {label:'Quá hạn', color:'#ef4444'},
};
type Bucket = keyof typeof meta;
type Entry = { task: Task; bucket: Bucket; late: number };
const buckets = Object.keys(meta) as Bucket[];
const dayFormat = new Intl.DateTimeFormat('vi-VN', {weekday:'long', day:'2-digit', month:'2-digit', timeZone:'UTC'});
const longDate = (key:string) => dayFormat.format(new Date(key));

interface CalendarViewProps {
  assigneeId?: string;
  managerId?: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ assigneeId, managerId }) => {
  const [detail, setDetail] = useState<Task | null>(null);
  const [revision, setRevision] = useState(0);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [today, setToday] = useState(() => dateKey());
  const [selectedDate, setSelectedDate] = useState(today);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setToday(dateKey()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    const loadTasks = async () => {
      if (managerId) {
        const [projects, allTasks] = await Promise.all([projectApi.getProjects(), taskApi.getTasks()]);
        const managedProjectIds = new Set(projects
          .filter((project) => String(project.leader_id ?? project.pmId) === managerId)
          .map((project) => String(project.id)));
        return allTasks.filter((task) => String(task.assigneeId ?? task.assignee_id) === managerId || managedProjectIds.has(String(task.projectId ?? task.project_id)));
      }
      return taskApi.getTasks(assigneeId ? { assigneeId } : undefined);
    };
    loadTasks()
      .then((data) => { if (active) setTasks(data); })
      .catch((loadError: unknown) => {
        if (!active) return;
        setTasks([]);
        setError(loadError instanceof Error ? loadError.message : 'Không thể tải lịch công việc.');
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [assigneeId, managerId, revision]);

  const [mode, setMode] = useState<'month' | 'day'>('month');
  const [filter, setFilter] = useState<Bucket | 'ALL'>('ALL');
  const [project, setProject] = useState('');
  const [person, setPerson] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<{ day: string } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const monthKey = selectedDate.slice(0, 7);
  const [year, month] = monthKey.split('-').map(Number);
  const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const count = new Date(year, month, 0).getDate();
  const days = Array.from({length: count}, (_, i) => monthKey + '-' + String(i + 1).padStart(2, '0'));

  const { groups, projects, people } = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    const projects = new Map<string, string>();
    const people = new Map<string, string>();
    for (const task of tasks) {
      const key = (task.deadline || task.dueDate || '').slice(0, 10);
      if (task.status === 'CANCELLED' || !key.startsWith(monthKey + '-')) continue;
      const pid = String(task.projectId ?? task.project_id);
      const uid = String(task.assigneeId || task.assignee_id || 0);
      projects.set(pid, task.projectName || task.project_name || 'Chưa có dự án');
      if (project && project !== pid) continue;
      people.set(uid, task.assigneeName || task.assignee_name || 'Chưa phân công');
      if (person && person !== uid) continue;
      const late = task.status === 'DONE' ? 0 : Math.max(0, -dayDifference(key, today));
      const bucket = late ? 'LATE' : task.status;
      if (filter !== 'ALL' && bucket !== filter) continue;
      const rows = groups.get(key) ?? [];
      rows.push({task, late, bucket});
      groups.set(key, rows);
    }
    for (const rows of groups.values()) rows.sort((a,b) => b.late - a.late);
    return {groups, projects, people};
  }, [tasks, monthKey, today, project, person, filter]);

  const changeMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0,7);
    setSelectedDate(next === today.slice(0,7) ? today : next + '-01');
    setProject('');
    setPerson('');
    setClosed(new Set());
    setTarget(null);
  };
  const selectDay = (key: string) => {
    setSelectedDate(key);
    setClosed(prev => { const next = new Set(prev); next.delete(key); return next; });
    setTarget({ day: key });
  };
  useLayoutEffect(() => {
    const panel = list.current;
    if (!panel) return;
    const group = panel.querySelector<HTMLElement>('[data-day="' + target?.day + '"]');
    const heading = group?.querySelector<HTMLElement>('[data-day-heading]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = Math.min(group?.offsetTop ?? 0, panel.scrollHeight - panel.clientHeight);
    const smooth = !!group && !reduced && Math.abs(panel.scrollTop - top) > 1;
    panel.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
    if (!heading || reduced) return;

    let animation: Animation | undefined;
    let timer: number;
    const highlight = () => {
      panel.removeEventListener('scroll', waitForScroll);
      animation = heading.animate([
        { backgroundColor: '#eff6ff', boxShadow: '0 0 0 0 transparent' },
        { backgroundColor: '#bfdbfe', boxShadow: '0 0 0 2px #60a5fa, 0 0 12px #3b82f659', offset: 0.2 },
        { backgroundColor: '#eff6ff', boxShadow: '0 0 0 0 transparent' },
      ], { duration: 950, easing: 'ease-in-out' });
    };
    // Replay even when the same date is selected, once scrolling settles.
    const waitForScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(highlight, 90);
    };
    if (smooth) {
      panel.addEventListener('scroll', waitForScroll, { passive: true });
      waitForScroll();
    } else {
      highlight();
    }
    return () => {
      panel.removeEventListener('scroll', waitForScroll);
      window.clearTimeout(timer);
      animation?.cancel();
    };
  }, [target, mode, monthKey, filter, project, person]);
  const agenda = mode === 'day' ? [selectedDate] : days.filter(key => groups.has(key) || key === target?.day);
  const entries = agenda.flatMap(key => groups.get(key) ?? []);
  const overdue = entries.filter(row => row.late).length;
  const field = 'min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700';

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(300px,27%,420px)]">
      <section className="min-w-0 rounded-3xl border bg-white p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold"><CalendarIcon size={18} className="text-blue-600" />
            {assigneeId ? 'Lịch cá nhân' : 'Lịch làm việc'} · {month}/{year}
          </h2>
          <div className="flex items-center gap-1">
            <button aria-label="Tháng trước" className={field} onClick={() => changeMonth(-1)}><ChevronLeft size={16}/></button>
            <button className={field} onClick={() => { changeMonth(0); selectDay(today); }}>Hôm nay</button>
            <button aria-label="Tháng sau" className={field} onClick={() => changeMonth(1)}><ChevronRight size={16}/></button>
          </div>
        </div>
        <div className="my-4 flex flex-wrap gap-2">
          <select className={field + ' sm:max-w-xs'} aria-label="Lọc theo dự án" value={project}
            onChange={e => {setProject(e.target.value); setPerson(''); setTarget(null);}}>
            <option value="">Tất cả dự án</option>
            {[...projects].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          {managerId && <select aria-label="Lọc theo người phụ trách" className={field} value={person}
            onChange={e => {setPerson(e.target.value); setTarget(null);}}>
            <option value="">Tất cả người phụ trách</option>
            {[...people].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
          </select>}
        </div>
        <div className="mb-3 flex flex-wrap gap-1 text-[11px] font-semibold">
          {(['ALL', ...buckets] as const).map(id => <button key={id} aria-pressed={filter === id}
            onClick={() => {setFilter(filter === id ? 'ALL' : id); setTarget(null);}}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-blue-200">
            {id === 'ALL' ? 'Tất cả' : <><span className="h-2 w-2 rounded-full" style={{background:meta[id].color}}/>{meta[id].label}</>}
          </button>)}
        </div>
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        {isLoading && <p role="status" className="text-xs text-slate-500">Đang tải lịch...</p>}
        <div className="grid grid-cols-7 gap-1 text-xs sm:gap-2">
          {['T2','T3','T4','T5','T6','T7','CN'].map(name => <div key={name} className="py-2 text-center font-semibold text-slate-500">{name}</div>)}
          {days.map((key,i) => {
            const rows = groups.get(key) ?? [];
            const counts = buckets.map(id => ({id, n:rows.filter(r => r.bucket === id).length})).filter(c => c.n);
            const summary = counts.map(c => meta[c.id].label + ': ' + c.n).join(', ');
            const done = counts.length === 1 && counts[0].id === 'DONE';
            return <button key={key} style={{gridColumnStart:i === 0 ? offset + 1 : undefined}}
              aria-label={longDate(key) + ', ' + rows.length + ' việc, ' + summary}
              aria-pressed={selectedDate === key} aria-current={today === key ? 'date' : undefined}
              title={summary} onClick={() => selectDay(key)}
              className="flex min-h-24 min-w-0 flex-col rounded-xl border border-slate-100 p-1 hover:border-blue-300 aria-pressed:border-blue-500 aria-pressed:bg-blue-50 sm:p-2">
              <span className="flex w-full flex-wrap items-center justify-between gap-0.5">
                <strong className={'grid h-6 w-6 place-items-center rounded-full ' + (today === key ? 'bg-blue-600 text-white' : '')}>{i+1}</strong>
                {!!rows.length && <span className="flex items-center gap-1 text-[10px] text-slate-500">
                  {done && <CheckCircle2 size={13} className="text-emerald-600"/>}{rows.length} việc
                </span>}
              </span>
              <span className="mt-auto flex flex-wrap gap-x-2 gap-y-1 py-1.5">
                {counts.map(({id,n}) => <span key={id} title={meta[id].label + ': ' + n}
                  className={'flex items-center gap-1 text-[10px] font-semibold ' + (id === 'LATE' ? 'text-red-600' : 'text-slate-600')}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{background:meta[id].color}}/>{n}
                </span>)}
              </span>
              <span className="flex h-1 w-full overflow-hidden rounded-full">
                {counts.map(({id,n}) => <span key={id} style={{flex:n,background:meta[id].color}}/>)}
              </span>
            </button>;
          })}
        </div>
      </section>
      <aside className="flex h-[65dvh] min-h-0 flex-col overflow-hidden rounded-3xl border bg-white lg:h-0 lg:min-h-full">
        <div className="border-b border-slate-100 p-4">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {(['month','day'] as const).map(id => <button key={id} aria-pressed={mode === id}
              onClick={() => { setMode(id); setClosed(new Set()); setTarget(id === 'day' ? { day: selectedDate } : null); }}
              className="flex-1 rounded-lg py-2 text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm">
              {id === 'month' ? 'Cả tháng' : 'Theo ngày'}
            </button>)}
          </div>
          <p aria-live="polite" className="mt-3 text-xs font-semibold">{entries.length} công việc
            {overdue > 0 && <span className="text-red-600"> · {overdue} quá hạn</span>}
          </p>
        </div>
        <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {!agenda.length && !isLoading && !error && <p className="p-4 text-xs text-slate-500">Không có công việc phù hợp trong tháng.</p>}
          {agenda.map(key => {
            const rows = groups.get(key) ?? [];
            const folded = closed.has(key);
            return <section key={key} data-day={key}>
              <div data-day-heading className={'sticky top-0 z-10 flex items-center rounded-lg text-xs font-bold ' + (key === selectedDate ? 'bg-blue-50 text-blue-700' : 'bg-white text-slate-700')}>
                <button className="flex flex-1 items-center justify-between p-3" onClick={() => selectDay(key)}>
                  {longDate(key)}<span className="text-[11px] font-medium">{rows.length} việc</span>
                </button>
                {mode === 'month' && !!rows.length && <button className="p-2" aria-expanded={!folded}
                  aria-label={(folded ? 'Mở rộng ' : 'Thu gọn ') + longDate(key)}
                  onClick={() => setClosed(prev => {
                    const next = new Set(prev);
                    if (folded) next.delete(key); else next.add(key);
                    return next;
                  })}><ChevronDown size={15} className={folded ? '-rotate-90' : ''}/></button>}
              </div>
              {!rows.length && !isLoading && !error && <p className="p-3 text-xs text-slate-500">Không có công việc phù hợp trong ngày.</p>}
              {!folded && rows.map(({task, bucket, late}) => (
                <button key={task.id} onClick={() => setDetail(task)}
                  style={{borderLeftColor:meta[bucket].color}}
                  className="my-2 block w-full rounded-xl border border-l-[3px] border-slate-100 p-3 text-left text-xs hover:bg-blue-50">
                  <span className="line-clamp-2 break-words font-bold leading-5">{task.title}</span>
                  <span className="my-1.5 block break-words text-[11px] leading-4 text-slate-500">
                    {task.projectName || task.project_name}
                    {managerId && ' · ' + (task.assigneeName || task.assignee_name || 'Chưa phân công')}
                  </span>
                  <span className="flex flex-wrap items-center gap-2"><StatusBadge status={task.status}/>
                    {late > 0 && <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold text-red-600">Trễ {late} ngày</span>}
                  </span>
                </button>
              ))}
            </section>;
          })}
        </div>
      </aside>
      {detail && <TaskDetailDialog detail={detail} onClose={() => setDetail(null)}
        onChanged={() => setRevision(value => value + 1)} />}
    </div>
  );
};
