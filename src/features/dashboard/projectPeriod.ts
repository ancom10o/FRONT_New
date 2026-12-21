import type { Scope } from '../../services/api/performance.api';
import { isFinishedProject } from '../tasks/projectStatus';
import { dateKey } from './metrics';

export function projectPeriod(scope?: Scope, today = dateKey()) {
  if (!scope?.key.startsWith('P:') || !isFinishedProject(scope.status ?? undefined)) return;
  const start = scope.startDate?.slice(0, 10);
  const end = scope.endDate?.slice(0, 10);
  if (!start || !end || start < '2000-01-01' || start > end || end > today) return;
  return { start, end };
}
