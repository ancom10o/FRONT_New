import type { Project, User } from '../../types';

type ProjectOwner = Pick<Project, 'leader_id' | 'pmId'>;

export const isProjectLeader = (user: User, project?: ProjectOwner | null): boolean =>
  user.role === 'MANAGER' && !!project && String(project.leader_id ?? project.pmId) === String(user.id);

export const canManageProject = (user: User, project?: ProjectOwner | null): boolean =>
  user.role === 'ADMIN' || isProjectLeader(user, project);
