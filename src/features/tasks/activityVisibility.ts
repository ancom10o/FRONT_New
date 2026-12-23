import type { ActivityLog } from '../../services/api/activity-log.api';

export const isVisibleActivity = ({ action }: ActivityLog) =>
  !/^(TASK_)?FOLLOWER_(ADDED|REMOVED)$/.test(action);
