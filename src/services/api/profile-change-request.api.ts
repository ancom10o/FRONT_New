import { apiClient, ApiResponse, unwrapResponse } from './client';

export interface ProfileChangeEvidence { id: number; fileName: string; fileSize?: number; uploadedByName?: string; createdAt?: string; }
export interface ProfileChangeRequest { id: number; requesterId: number; requesterName: string; requesterEmail: string; requesterDepartmentName?: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; currentData?: Record<string, unknown>; requestedData: Record<string, unknown>; evidenceFiles?: ProfileChangeEvidence[]; reviewNote?: string; createdAt: string; reviewedAt?: string; }
export const profileChangeRequestApi = {
  submit: async (payload: Record<string, unknown>, files: File[] = []) => {
    const body = new FormData();
    body.append('payload', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    files.forEach((file) => body.append('files', file));
    return unwrapResponse((await apiClient.post<ApiResponse<ProfileChangeRequest>>('/profile-change-requests', body, {
      headers: { 'Content-Type': undefined },
    })).data);
  },
  getPending: async () => unwrapResponse((await apiClient.get<ApiResponse<ProfileChangeRequest[]>>('/profile-change-requests/pending')).data),
  getAll: async () => unwrapResponse((await apiClient.get<ApiResponse<ProfileChangeRequest[]>>('/profile-change-requests')).data),
  review: async (id: number, approved: boolean, note = '', requestedData?: Record<string, unknown>) => unwrapResponse((await apiClient.patch<ApiResponse<ProfileChangeRequest>>(`/profile-change-requests/${id}/review`, { approved, note, requestedData })).data),
  downloadEvidence: async (id: number) => (await apiClient.get<Blob>(`/attachments/download/${id}`, { responseType: 'blob' })).data,
};
