import { finiteNumber } from '../../components/common/displayLabel';
import { apiClient, ApiResponse, unwrapResponse } from './client';
import { HRScorecardRecord, Task } from '../../types';
import { mapTask, taskApi, type BackendTask } from './task.api';
import type { ProjectMember } from './project-member.api';

export type WorkloadMembership = Pick<ProjectMember, 'projectId' | 'userId' | 'projectRole'> & { projectName: string };
type StaffWorkloadResponse = { memberships: WorkloadMembership[]; tasks: BackendTask[] };

export const hrApi = {
  getWorkloads: async () => {
    const response = await apiClient.get<ApiResponse<StaffWorkloadResponse>>('/hr/workloads');
    const { memberships, tasks } = unwrapResponse(response.data);
    return { memberships, tasks: tasks.map(mapTask) };
  },

  getScorecards: async (): Promise<HRScorecardRecord[]> => {
    const response = await apiClient.get<ApiResponse<HRScorecardRecord[]> | HRScorecardRecord[]>('/hr/scorecards');
    const payload = response.data;
    const records = 'success' in payload ? unwrapResponse(payload) : payload;
    return records.map(normalizeScorecard);
  },

  getViolations: async (): Promise<Task[]> => {
    // Lấy danh sách các task vi phạm hoặc cần đánh giá kỷ luật
    const tasks = await taskApi.getTasks();
    return tasks.filter((task) => (task.overdueDays ?? 0) > 0);
  },
};

const normalizeScorecard = (record: HRScorecardRecord): HRScorecardRecord => ({
  ...record,
  totalTasks: finiteNumber(record.totalTasks ?? 0),
  completedTasks: finiteNumber(record.completedTasks ?? 0),
  onTimeTasks: finiteNumber(record.onTimeTasks ?? 0),
  overdueTasks: finiteNumber(record.overdueTasks ?? 0),
  onTimeRate: finiteNumber(record.onTimeRate ?? 0),
  avgOverdueDays: finiteNumber(record.avgOverdueDays ?? 0),
  avgWeightScore: finiteNumber(record.avgWeightScore ?? 0),
  overallScore: finiteNumber(record.overallScore ?? 0),
  rankTier: record.rankTier || '-',
});
