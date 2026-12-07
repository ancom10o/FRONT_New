import { apiClient, ApiResponse, unwrapResponse } from './client';
export interface ChatAttachment { id: number; fileName: string; fileSize?: number; fileUrl?: string; }
export interface ChatConversation { id: number; type: 'PROJECT' | 'DEPARTMENT' | 'DIRECT'; projectId?: number; departmentId?: number; title: string; subtitle?: string; lastMessageAt?: string; unreadCount: number; }
export interface ChatMessage { id: number; senderId: number; senderName: string; senderAvatarUrl?: string; content: string; createdAt: string; attachments: ChatAttachment[]; mentionedUserIds: number[]; }
export const chatApi = {
  list: async () => unwrapResponse((await apiClient.get<ApiResponse<ChatConversation[]>>('/chats')).data),
  openProject: async (projectId: number) => unwrapResponse((await apiClient.post<ApiResponse<ChatConversation>>(`/chats/project/${projectId}`)).data),
  openDepartment: async (departmentId: number) => unwrapResponse((await apiClient.post<ApiResponse<ChatConversation>>(`/chats/department/${departmentId}`)).data),
  openDirect: async (userId: number) => unwrapResponse((await apiClient.post<ApiResponse<ChatConversation>>(`/chats/direct/${userId}`)).data),
  messages: async (id: number) => unwrapResponse((await apiClient.get<ApiResponse<ChatMessage[]>>(`/chats/${id}/messages`)).data),
  markRead: async (id: number) => { await apiClient.patch(`/chats/${id}/read`); },
  send: async (id: number, content: string, mentionedUserIds: number[] = []) => unwrapResponse((await apiClient.post<ApiResponse<ChatMessage>>(`/chats/${id}/messages`, { content, mentionedUserIds })).data),
  upload: async (messageId: number, file: File) => { const form = new FormData(); form.append('file', file); return unwrapResponse((await apiClient.post<ApiResponse<ChatAttachment>>(`/chats/messages/${messageId}/files`, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data); },
};
