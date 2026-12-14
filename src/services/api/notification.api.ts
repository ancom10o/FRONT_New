import { apiClient, ApiResponse, unwrapResponse } from './client';

export interface AppNotification { id: number; type: string; title: string; message: string; link?: string; read: boolean; createdAt: string; }
export const notificationApi = {
  getMine: async () => unwrapResponse((await apiClient.get<ApiResponse<AppNotification[]>>('/notifications')).data),
  markRead: async (id: number) => { unwrapResponse((await apiClient.patch<ApiResponse<null>>(`/notifications/${id}/read`)).data); },
  markAllRead: async () => { unwrapResponse((await apiClient.patch<ApiResponse<null>>('/notifications/read-all')).data); },
};
