import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { useFilterStore } from '../../store/filter.store';
import { useGetProjects, useCreateProject } from '../../hooks/useProjects';
import { ArrowRight, Plus, FolderKanban, Search, ArrowUpDown } from 'lucide-react';
import { Project, ProjectStatus } from '../../types';
import { ProjectFormModal } from './ProjectFormModal';
import { SkeletonTable } from '../../components/common/SkeletonTable';
import { EmptyState } from '../../components/common/EmptyState';
import { ProjectFormData } from '../../schema/project.schema';
import { ProjectWorkspace } from './ProjectWorkspace';

const projectStatusLabels: Record<ProjectStatus, string> = {
  PLANNING: 'Đang lên kế hoạch',
  ACTIVE: 'Đang thực hiện',
  FROZEN: 'Tạm dừng',
  COMPLETED: 'Hoàn thành',
  ARCHIVED: 'Lưu trữ',
};

const projectStatusStyles: Record<ProjectStatus, string> = {
  PLANNING: 'bg-slate-100 text-slate-600',
  ACTIVE: 'bg-blue-50 text-blue-700',
  FROZEN: 'bg-amber-50 text-amber-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  ARCHIVED: 'bg-slate-100 text-slate-500',
};

export const ProjectList: React.FC = () => {
  const { currentUser, canCreateProject, notificationTarget, setNotificationTarget } = useAuthStore();
  const { filters } = useFilterStore();
  const { projects, isLoading, error, refetch } = useGetProjects(filters);
  const { createProject } = useCreateProject();

  const [activeSection, setActiveSection] = useState<'list' | 'create'>('list');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  useEffect(() => {
    if (!notificationTarget?.projectId || isLoading) return;
    const project = projects.find((item) => String(item.id) === notificationTarget.projectId);
    if (project) setSelectedProject(project);
    setNotificationTarget(null);
  }, [notificationTarget, projects, isLoading, setNotificationTarget]);
  const [managerSearch, setManagerSearch] = useState('');
  const [managerStatus, setManagerStatus] = useState<'ALL' | ProjectStatus>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'NAME' | 'DEADLINE' | 'PROGRESS'>('NEWEST');
  const isManager = currentUser.role === 'MANAGER';
  const managedProjects = projects;
  const displayedProjects = managedProjects.filter((project) =>
      `${project.name} ${project.description || ''}`.toLowerCase().includes(managerSearch.toLowerCase())
      && (managerStatus === 'ALL' || project.status === managerStatus))
    .slice().sort((a, b) => sortBy === 'NAME' ? a.name.localeCompare(b.name, 'vi')
      : sortBy === 'DEADLINE' ? String(a.endDate).localeCompare(String(b.endDate))
        : sortBy === 'PROGRESS' ? Number(b.progressPercent || 0) - Number(a.progressPercent || 0)
          : Number(b.id) - Number(a.id));

  if (selectedProject) {
    return (
      <div className="h-full min-h-0 overflow-y-auto">
      <ProjectWorkspace
        project={selectedProject}
        onBack={() => { setSelectedProject(null); void refetch(); }}
      />
      </div>
    );
  }

  const handleOpenCreate = () => {
    setActiveSection('create');
  };

  const handleSaveProject = async (data: ProjectFormData) => {
    await createProject(data);
    await refetch();
    setActiveSection('list');
  };

  const sectionTabs = (
    <div role="tablist" aria-label="Dự án" className="flex w-fit gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <button
        type="button"
        role="tab"
        aria-selected={activeSection === 'list'}
        onClick={() => setActiveSection('list')}
        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'list' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
      >
        <FolderKanban className="h-4 w-4" aria-hidden="true" />
        Danh sách dự án
      </button>
      {canCreateProject() && (
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'create'}
          onClick={handleOpenCreate}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${activeSection === 'create' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo dự án
        </button>
      )}
    </div>
  );

  if (activeSection === 'create' && canCreateProject()) {
    return (
      <div className="min-h-0 space-y-4 overflow-y-auto">
        {sectionTabs}
        <ProjectFormModal
          isOpen
          presentation="page"
          fixedLeader={isManager ? currentUser : undefined}
          onClose={() => setActiveSection('list')}
          onSubmitSuccess={handleSaveProject}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-hidden">
      {sectionTabs}
      <section className="shrink-0 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-sm font-bold text-slate-800">{isManager ? 'Dự án của tôi' : 'Danh sách dự án'}</h2></div>
          {canCreateProject() && <button type="button" onClick={handleOpenCreate} className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"><Plus className="h-4 w-4" />Tạo dự án</button>}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            ['Tổng số dự án', managedProjects.length, 'bg-slate-50 text-slate-700'],
            ['Đang lên kế hoạch', managedProjects.filter((project) => project.status === 'PLANNING').length, 'bg-slate-50 text-slate-700'],
            ['Đang thực hiện', managedProjects.filter((project) => project.status === 'ACTIVE').length, 'bg-blue-50 text-blue-700'],
            ['Hoàn thành', managedProjects.filter((project) => project.status === 'COMPLETED').length, 'bg-emerald-50 text-emerald-700'],
            ['Tạm dừng', managedProjects.filter((project) => project.status === 'FROZEN').length, 'bg-amber-50 text-amber-700'],
            ['Lưu trữ', managedProjects.filter((project) => project.status === 'ARCHIVED').length, 'bg-slate-100 text-slate-600'],
          ].map(([label, value, style]) => <div key={String(label)} className={`rounded-2xl p-3 ${style}`}><div className="text-xl font-bold">{value as number}</div><div className="mt-1 text-[10px] opacity-75">{String(label)}</div></div>)}
        </div>
      </section>

      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-bold text-slate-800">{isManager ? `Dự án tham gia (${displayedProjects.length})` : `Các dự án (${displayedProjects.length})`}</h3>
          <div className="flex w-full flex-col gap-2 lg:w-auto lg:flex-row">
            <label className="relative block sm:w-64"><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><input value={managerSearch} onChange={(event) => setManagerSearch(event.target.value)} placeholder="Tìm tên hoặc mô tả dự án..." className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></label>
            <select aria-label="Lọc dự án theo trạng thái" value={managerStatus} onChange={(event) => setManagerStatus(event.target.value as 'ALL' | ProjectStatus)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 outline-none focus:border-blue-400">
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(projectStatusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select>
            <label className="relative"><ArrowUpDown className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"/><select aria-label="Sắp xếp dự án" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-600"><option value="NEWEST">Mới nhất</option><option value="NAME">Tên A–Z</option><option value="DEADLINE">Hạn hoàn thành gần nhất</option><option value="PROGRESS">Tiến độ cao nhất</option></select></label>
          </div>
        </div>
        {isLoading ? <SkeletonTable rows={4} cols={6} /> : error ? <div role="alert" className="p-5 text-sm text-slate-700">{error} <button type="button" onClick={() => void refetch()} className="font-semibold text-blue-700">Thử lại</button></div> : displayedProjects.length === 0 ? (
          <EmptyState title={isManager ? (managedProjects.length ? 'Không tìm thấy dự án phù hợp' : 'Bạn chưa có dự án') : 'Chưa có dự án'} description={isManager ? (managedProjects.length ? 'Thử từ khóa hoặc trạng thái khác.' : 'Dự án bạn chủ trì hoặc tham gia sẽ xuất hiện tại đây.') : 'Tạo dự án mới để bắt đầu theo dõi tiến độ.'} actionText={canCreateProject() ? 'Tạo dự án' : undefined} onAction={canCreateProject() ? handleOpenCreate : undefined} />
        ) : (
          <div className="bounded-list-region">
            <table className="w-full min-w-[850px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                <tr><th className="px-5 py-3 font-semibold">Dự án</th><th className="px-4 py-3 font-semibold">PM phụ trách</th><th className="px-4 py-3 font-semibold">Trạng thái</th><th className="px-4 py-3 font-semibold">Thời gian</th><th className="px-4 py-3 font-semibold">Tiến độ</th><th className="px-4 py-3 text-center font-semibold">Công việc</th><th className="px-5 py-3 text-right font-semibold">Hành động</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProjects.map((project) => {
                  const progress = Math.max(0, Math.min(100, Number(project.progressPercent ?? project.progress_percent ?? 0)));
                  return <tr key={project.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5"><div className="font-semibold text-slate-800">{project.name}</div><div className="mt-1 max-w-sm truncate text-[10px] text-slate-400">{project.description || 'Chưa có mô tả'}</div></td>
                    <td className="px-4 py-3.5 text-slate-600">{project.leader_name || project.pmName || '—'}</td>
                    <td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${projectStatusStyles[project.status]}`}>{projectStatusLabels[project.status]}</span></td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">{String(project.startDate || project.start_date || '').slice(0, 10)} – {String(project.endDate || project.end_date || '').slice(0, 10)}</td>
                    <td className="px-4 py-3.5"><div className="flex min-w-28 items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} /></div><span className="w-10 text-right text-[10px] font-bold text-slate-700">{progress}%</span></div></td>
                    <td className="px-4 py-3.5 text-center text-slate-600">{project.completedTasks ?? project.completed_tasks ?? 0}/{project.totalTasks ?? project.total_tasks ?? 0}</td>
                    <td className="px-5 py-3.5 text-right"><button type="button" aria-label={`Mở chi tiết dự án ${project.name}`} title="Mở chi tiết dự án" onClick={() => setSelectedProject(project)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-blue-600 transition hover:bg-blue-50"><ArrowRight className="h-4 w-4" /></button></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
