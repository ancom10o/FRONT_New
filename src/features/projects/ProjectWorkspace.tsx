import React, { useEffect, useState } from 'react';
import { ArrowLeft, GanttChart, History, LayoutDashboard, Columns3 } from 'lucide-react';
import { Project, Task } from '../../types';
import { taskApi } from '../../services/api/task.api';
import { ProjectMember, projectMemberApi } from '../../services/api/project-member.api';
import { useAuthStore } from '../../store/auth.store';
import { TaskFormModal } from '../tasks/TaskFormModal';
import { TaskFormData } from '../../schema/task.schema';
import { ProjectGantt } from './ProjectGantt';
import { ActivityLog, activityLogApi } from '../../services/api/activity-log.api';
import { ProjectMembersModal } from './ProjectMembersModal';
import { ProjectFormModal } from './ProjectFormModal';
import { ProjectFormData as ProjectEditData } from '../../schema/project.schema';
import { projectApi } from '../../services/api/project.api';
import { ProjectOverview } from './ProjectOverview';
import { canManageProject, isProjectLeader } from './projectPermissions';
import { ProjectKanban } from './ProjectKanban';
import { TaskDetailDrawer } from '../tasks/TaskDetailDrawer';

interface ProjectWorkspaceProps {
  project: Project;
  onBack: () => void;
}

type ProjectTab = 'overview' | 'kanban' | 'gantt' | 'history';

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({ project: initialProject, onBack }) => {
  const [updatedProject, setUpdatedProject] = useState<Project | null>(null);
  const project = updatedProject?.id === initialProject.id ? updatedProject : initialProject;
  const { currentUser } = useAuthStore();
  const isEmployeeView = currentUser.role === 'EMPLOYEE';
  const [activeTab, setActiveTab] = useState<ProjectTab>(isEmployeeView ? 'kanban' : 'overview');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [membersLoading, setMembersLoading] = useState(true);
  const [taskError, setTaskError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [projectActivity, setProjectActivity] = useState<ActivityLog[]>([]);
  const [activityRevision, setActivityRevision] = useState(0);
  const [workflowNotice, setWorkflowNotice] = useState('');
  const [workflowError, setWorkflowError] = useState('');
  const [completionReason, setCompletionReason] = useState('Chưa đáp ứng điều kiện nghiệm thu dự án.');
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [completionBusy, setCompletionBusy] = useState(false);

  const loadTasks = async () => {
    setLoading(true);
    setTaskError('');
    try {
      const [updatedTasks, updatedProject] = await Promise.all([
        taskApi.getTasks({ projectId: String(project.id) }),
        projectApi.getProjectById(project.id),
      ]);
      setTasks(updatedTasks);
      setDetailTask((current) => current ? updatedTasks.find((task) => String(task.id) === String(current.id)) ?? null : null);
      setUpdatedProject(updatedProject);
      setActivityRevision((value) => value + 1);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Không thể tải đầu việc dự án.');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loadMembers = async () => {
    setMembersLoading(true);
    setMemberError('');
    try {
      setMembers(await projectMemberApi.getMembers(project.id));
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : 'Không thể tải thành viên dự án.');
    } finally {
      setMembersLoading(false);
    }
  };

  useEffect(() => {
    void loadTasks().catch(() => undefined);
    void loadMembers();
  }, [project.id]);

  useEffect(() => {
    if (isEmployeeView) return;
    let active = true;
    activityLogApi.getForProject(project.id)
      .then((activity) => { if (active) setProjectActivity(activity); })
      .catch(() => { if (active) setProjectActivity([]); });
    return () => { active = false; };
  }, [project.id, activityRevision, isEmployeeView]);

  const saveTask = async (data: TaskFormData, isEditing: boolean) => {
    const payload = { ...data, projectId: String(project.id) };
    if (isEditing && editingTask) await taskApi.updateTask(editingTask.id, payload);
    else await taskApi.createTask(payload);
    await loadTasks();
    setTaskModalOpen(false);
  };

  const deleteTask = async (task: Task) => {
    if (!window.confirm(`Xóa công việc "${task.title}"?`)) return;
    try {
      await taskApi.deleteTask(task.id);
      setDetailTask(null);
      await loadTasks();
      setWorkflowNotice('Đã xóa công việc.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Không thể xóa công việc.');
    }
  };

  const isProjectOperator = canManageProject(currentUser, project);
  const projectPaused = project.status === 'FROZEN';
  const pendingCompletion = project.completionStatus === 'PENDING';
  const isLeader = isProjectLeader(currentUser, project);
  const allTasksDone = tasks.some((task) => task.status === 'DONE')
    && tasks.every((task) => task.status === 'DONE' || task.status === 'CANCELLED');
  const runProjectWorkflow = async (success: string, action: () => Promise<Project>) => {
    setTaskError('');
    setWorkflowNotice('');
    setWorkflowError('');
    setCompletionBusy(true);
    try {
      const result = await action();
      setUpdatedProject(result);
      setTasks((items) => items.map((task) => ({ ...task, projectStatus: result.status })));
      setDetailTask((task) => task ? { ...task, projectStatus: result.status } : task);
      setActivityRevision((value) => value + 1);
      setWorkflowNotice(success);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : 'Thao tác không thành công.');
    } finally {
      setCompletionBusy(false);
    }
  };

  const tabs: Array<{ id: ProjectTab; label: string; icon: typeof LayoutDashboard }> = isEmployeeView ? [
    { id: 'kanban', label: 'Kanban', icon: Columns3 },
  ] : [
    { id: 'overview', label: 'Tổng quan dự án', icon: LayoutDashboard },
    { id: 'kanban', label: 'Kanban', icon: Columns3 },
    { id: 'gantt', label: 'Gantt', icon: GanttChart },
    { id: 'history', label: 'Thêm nhân sự', icon: History },
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={onBack} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600"><ArrowLeft className="h-3.5 w-3.5" />Danh sách dự án</button><span className="truncate text-[10px] font-semibold text-slate-400">{project.projectCode || project.project_code} · {project.name}</span></div>
        <div role="tablist" aria-label="Thông tin chi tiết dự án" className="mt-3 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeTab === id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
        </div>
      </section>

      {projectPaused && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <b>Dự án đang tạm dừng.</b> Bạn vẫn có thể xem công việc và lịch sử.
          {project.pauseReason && <p className="mt-1 whitespace-pre-wrap break-words">{project.pauseReason}</p>}
        </div>
      )}
      {taskError && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">{taskError}</div>}
      {workflowError && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700">{workflowError}</div>}
      {workflowNotice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">{workflowNotice}</div>}

      {activeTab === 'overview' && (
        <ProjectOverview
          project={project} tasks={tasks} members={members} projectActivity={projectActivity}
          loading={loading || membersLoading} error={taskError || memberError}
          canOperate={isProjectOperator} canEdit={currentUser.role === 'ADMIN' || (isProjectOperator && !['COMPLETED','ARCHIVED','CANCELLED'].includes(project.status))}
          isLeader={isLeader} allTasksDone={allTasksDone} hasPendingCompletion={!!pendingCompletion}
          pendingCompletionStatus={project.completionStatus} completionBusy={completionBusy} canApproveCompletion={currentUser.role === 'ADMIN' && !projectPaused}
          rejectionReason={completionReason} onRejectionReasonChange={setCompletionReason}
          onEdit={() => setProjectModalOpen(true)} onCreateTask={() => { setEditingTask(null); setTaskModalOpen(true); }}
          onOpenTask={setDetailTask} onNavigate={(tab) => tab === 'history' ? setMembersModalOpen(true) : setActiveTab(tab)}
          onManageMembers={() => setMembersModalOpen(true)}
          onPauseProject={isProjectOperator
            ? (reason) => void runProjectWorkflow('Đã tạm dừng dự án.', () => projectApi.pauseProject(project.id, reason))
            : undefined}
          onResumeProject={isProjectOperator
            ? () => void runProjectWorkflow('Đã tiếp tục dự án.', () => projectApi.resumeProject(project.id))
            : undefined}
          onRequestCompletion={() => void runProjectWorkflow('Đã gửi yêu cầu hoàn thành dự án.', () => projectApi.requestCompletion(project.id))}
          onApproveCompletion={() => void runProjectWorkflow('Đã phê duyệt hoàn thành dự án.', () => projectApi.decideCompletion(project.id, true))}
          onRejectCompletion={() => void runProjectWorkflow('Đã từ chối yêu cầu.', () => projectApi.decideCompletion(project.id, false, completionReason))}
        />
      )}

      {activeTab === 'kanban' && (
        <ProjectKanban tasks={tasks} members={members} loading={loading || membersLoading} error={taskError || memberError}
          canCreate={!projectPaused && isProjectOperator && (currentUser.role === 'ADMIN' || ['PLANNING','ACTIVE'].includes(project.status))}
          onCreate={() => { setEditingTask(null); setTaskModalOpen(true); }} onOpen={setDetailTask}/>
      )}

      {activeTab === 'gantt' && (
        loading ? <div role="status" className="rounded-3xl border border-slate-100 bg-white p-12 text-center text-xs text-slate-400">Đang tải tiến độ...</div>
          : <ProjectGantt project={project} tasks={tasks} onOpenTask={setDetailTask} onChanged={loadTasks} />
      )}

      {activeTab === 'history' && <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-800">Thành viên và quyền dự án</h3>{isProjectOperator && <button onClick={() => setMembersModalOpen(true)} className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white">Quản lý thành viên</button>}</div><div className="mt-3 space-y-2">{members.map((member) => <div key={String(member.userId)} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs"><div><b>{member.fullName}</b><span className="ml-2 text-slate-400">{member.email}</span></div><span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">{String(member.userId) === String(project.leader_id ?? project.pmId) ? 'PROJECT LEADER' : member.projectRole}</span></div>)}</div></section>
        <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"><h3 className="text-sm font-bold text-slate-800">Lịch sử nghiệp vụ</h3><div className="mt-3 max-h-96 space-y-2 overflow-y-auto">{projectActivity.map((item) => <div key={item.id} className="rounded-xl bg-slate-50 p-3 text-xs"><b>{item.action}</b><p className="mt-1 text-slate-500">{item.newValue || item.performedByName}</p><span className="mt-1 block text-[10px] text-slate-400">{item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : '—'}</span></div>)}{projectActivity.length === 0 && <p className="text-xs text-slate-400">Chưa có lịch sử thao tác.</p>}</div></section>
      </div>}

      <TaskFormModal isOpen={taskModalOpen} onClose={() => setTaskModalOpen(false)} onSubmitSuccess={saveTask} initialTask={editingTask} defaultProjectId={String(project.id)} />
      <ProjectFormModal isOpen={projectModalOpen} onClose={() => setProjectModalOpen(false)} initialProject={project} canChangeLeader={currentUser.role === 'ADMIN'} onSubmitSuccess={async (data: ProjectEditData) => { const updated = await projectApi.updateProject(project.id, data); setUpdatedProject(updated); setActivityRevision((value) => value + 1); setWorkflowNotice('Đã cập nhật dự án.'); }} />
      <TaskDetailDrawer task={detailTask} canEdit={isProjectOperator && !projectPaused} canOverrideLock={currentUser.role === 'ADMIN'} onClose={() => setDetailTask(null)} onChanged={loadTasks}
        onEdit={(task) => { setDetailTask(null); setEditingTask(task); setTaskModalOpen(true); }} onDelete={deleteTask}/>
      {membersModalOpen && <ProjectMembersModal project={project} onClose={() => { setMembersModalOpen(false); void loadMembers(); }} />}
    </div>
  );
};
