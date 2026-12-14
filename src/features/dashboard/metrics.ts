const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function dateKey(date = new Date()) {
  const parts = formatter.formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}

// Compare calendar dates. A deadline remains valid throughout its local day.
export function dayDifference(deadline?: string, today = dateKey()) {
  if (!deadline) return NaN;
  return (Date.parse(deadline.slice(0,10)) - Date.parse(today)) / 86400000;
}

export function completionPercent(done: number, total: number, cancelled: number) {
  const eligible = total - cancelled;
  return eligible > 0 ? Math.round(100 * done / eligible) : 0;
}

export function isOpenTask(task: {status: string}) {
  return !['CANCELLED', 'DONE', 'COMPLETED'].includes(task.status);
}

export function workloadUnits(tasks: {status: string; workload?: string | null}[]) {
  return tasks.filter(isOpenTask).reduce((sum, task) =>
    sum + (task.workload === 'HIGH' ? 4 : task.workload === 'MEDIUM' ? 2 : 1), 0);
}

type DatedTask = { status: string; deadline?: string; dueDate?: string };

export function nearestDeadlineFirst<T extends DatedTask>(tasks: T[], today = dateKey()) {
  return tasks.map(task => {
    const days = dayDifference(task.deadline || task.dueDate, today);
    const group = !Number.isFinite(days) ? 2 : isOpenTask(task) ? 0 : 1;
    return { task, days, group };
  }).sort((a,b) => a.group - b.group || Math.abs(a.days) - Math.abs(b.days) || a.days - b.days)
    .map(item => item.task);
}
