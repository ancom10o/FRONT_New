import { apiClient, ApiResponse, unwrapResponse } from './client';
import { extractDocumentText } from '../../features/members/cv-extractor';

export interface EmployeeProfile {
  id: number;
  fullName: string;
  email: string;
  departmentId?: number;
  departmentName?: string;
  systemRole?: string;
  status?: string;
  userCreatedAt?: string;
  profile?: {
    avatarUrl?: string;
    phone?: string;
    dateOfBirth?: string;
    gender?: string;
    address?: string;
    cccd?: string;
    departmentBusiness?: string;
    skills?: unknown[];
    educations?: unknown[];
    certifications?: unknown[];
    languages?: unknown[];
    notes?: Record<string, unknown>;
    createdAt?: string;
    updatedAt?: string;
  } | null;
}

export interface CvExtraction {
  extractedName?: string | null;
  extractedEmail?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  cccd?: string | null;
  skills?: unknown[];
  educations?: unknown[];
  certifications?: unknown[];
  languages?: unknown[];
  professionalSummary?: string | null;
  experienceYears?: number | null;
  workExperience?: unknown[];
  projects?: unknown[];
  notes?: Record<string, unknown>;
}

export const employeeProfileApi = {
  updateMyAvatar: async (avatarDataUrl: string): Promise<EmployeeProfile> => {
    const response = await apiClient.put<ApiResponse<EmployeeProfile>>('/employee-profiles/me/avatar', { avatarDataUrl });
    return unwrapResponse(response.data);
  },
  getByUserId: async (userId: number | string): Promise<EmployeeProfile> => {
    const response = await apiClient.get<ApiResponse<EmployeeProfile>>(`/employee-profiles/${userId}`);
    return unwrapResponse(response.data);
  },
  updateByUserId: async (userId: number | string, payload: Record<string, unknown>): Promise<EmployeeProfile> => {
    const response = await apiClient.put<ApiResponse<EmployeeProfile>>(`/employee-profiles/${userId}`, payload);
    return unwrapResponse(response.data);
  },
  extractCv: async (file: File, targetUserId: number): Promise<CvExtraction> => {
    const text = await extractDocumentText(file);
    const response = await apiClient.post<ApiResponse<CvExtraction>>('/ai/cv-extract', { text, targetUserId }, {
      timeout: 150000,
    });
    return unwrapResponse(response.data);
  },
};
