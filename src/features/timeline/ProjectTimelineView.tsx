import { confirmDeleteTask } from '../../components/common/ConfirmDialog';
import React, { useEffect, useMemo, useState } from 'react';
import { Project, Task } from '../../types';
import { projectApi } from '../../services/api/project.api';
import { taskApi } from '../../services/api/task.api';
import { useAuthStore } from '../../store/auth.store';
import { TaskDetailDrawer } from '../tasks/TaskDetailDrawer';
import { RescheduleTaskModal } from './RescheduleTaskModal';
import { ProjectWorkspace } from '../projects/ProjectWorkspace';
import { canManageProject } from '../projects/projectPermissions';

import { TimelineChart } from "./TimelineChart";

export const ProjectTimelineView: React.FC<{ managerId?: string }> = () => {
  const currentUser = useAuthStore((state) => state.currentUser);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [scheduleTask, setScheduleTask] = useState<Task | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const activeProjects = useMemo(() => projects.filter((project) => project.status === 'ACTIVE'), [projects]);
  const activeProjectIds = useMemo(() => new Set(activeProjects.map((project) => String(project.id))), [activeProjects]);
  const activeTasks = useMemo(() => tasks.filter((task) => activeProjectIds.has(String(task.projectId ?? task.project_id))), [activeProjectIds, tasks]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [visibleProjects, visibleTasks] = await Promise.all([projectApi.getProjects(), taskApi.getTasks()]);
      setProjects(visibleProjects);
      setTasks(visibleTasks);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Không thể tải dữ liệu Gantt.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const canReschedule = (task: Task) => {
    const project = projects.find((item) => String(item.id) === String(task.projectId ?? task.project_id));
    return (project?.status ?? task.projectStatus) !== 'FROZEN' && canManageProject(currentUser, project)
      && (currentUser.role === 'ADMIN' || !['REVIEW', 'DONE', 'CANCELLED'].includes(task.status));
  };
  if (selectedProject) return <div className="h-full min-h-0 overflow-y-auto"><ProjectWorkspace project={selectedProject} onBack={() => { setSelectedProject(null); void load(); }} /></div>;

  return <div className="flex h-full min-h-0 flex-col gap-2">
    {error && <div role="alert" className="rounded-2xl bg-red-50 p-3 text-xs text-red-700">{error}</div>}
    {loading && !projects.length ? <div className="min-h-0 flex-1 animate-pulse rounded-2xl bg-slate-100" /> :
      activeProjects.length ? <TimelineChart projects={activeProjects} tasks={activeTasks} onOpenProject={setSelectedProject} onOpenTask={setDetailTask} onChanged={load} />
        : <div className="grid min-h-0 flex-1 place-items-center rounded-2xl border border-slate-200 bg-white px-4 text-center text-sm text-slate-500">Chưa có dự án đang thực hiện để hiển thị trên Gantt.</div>}
    <TaskDetailDrawer task={detailTask} canEdit={detailTask ? canReschedule(detailTask) : false} canOverrideLock={currentUser.role === 'ADMIN'} onClose={() => setDetailTask(null)} onChanged={load} onEdit={(task) => { setDetailTask(null); setScheduleTask(task); }} onDelete={async (task) => { if (!await confirmDeleteTask(task.title)) return; await taskApi.deleteTask(task.id); setDetailTask(null); await load(); }} />
    <RescheduleTaskModal task={scheduleTask} onClose={() => setScheduleTask(null)} onSave={async (task, startDate, deadline, reason) => { await taskApi.rescheduleTask(task, startDate, deadline, reason); await load(); }} />
  </div>;
};
