import React from 'react';
import { Project, Task } from '../../types';
import { TimelineChart } from '../timeline/TimelineChart';

interface Props {
  project: Project;
  tasks: Task[];
  onOpenTask?: (task: Task) => void;
  onChanged?: () => void | Promise<void>;
}

export const ProjectGantt: React.FC<Props> = ({ project, tasks, onOpenTask, onChanged }) => (
  <TimelineChart
    key={project.id}
    project={project}
    projects={[project]}
    tasks={tasks.filter(task => String(task.projectId ?? task.project_id) === String(project.id))}
    onOpenTask={task => onOpenTask?.(task)}
    onChanged={() => onChanged?.()}
  />
);
