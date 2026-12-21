import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ||
  '/api';

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = sessionStorage.getItem('accessToken');
    if (token && config.headers) {
      config.headers.Authorization = ['Bearer', token].join(' ');
    }
    return config;
  },
  (error: unknown) => Promise.reject(error)
);

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const login = error.config?.url === '/auth/login';
    const messages: Record<number, string> = {
      400: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.',
      401: login ? 'Email hoặc mật khẩu chưa đúng.' : 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      403: 'Bạn chưa có quyền thực hiện thao tác này.',
      404: 'Không tìm thấy nội dung này. Vui lòng tải lại danh sách.',
      409: 'Thông tin bị trùng hoặc đã thay đổi. Vui lòng kiểm tra lại.',
      413: 'Tệp quá lớn. Vui lòng chọn tệp nhỏ hơn.',
      422: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại trước khi lưu.',
      429: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    };
    const message = !status
      ? 'Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại.'
      : messages[status] ?? 'Chưa thể xử lý yêu cầu. Vui lòng thử lại sau.';
    if (status === 401 && !login && sessionStorage.getItem('accessToken') &&
        error.config?.headers?.Authorization === 'Bearer ' + sessionStorage.getItem('accessToken')) {
      sessionStorage.removeItem('accessToken');
      window.dispatchEvent(new Event('session-expired'));
    }
    return Promise.reject(new ApiError(message, status));
  }
);

export const unwrapResponse = <T>(response: ApiResponse<T>): T => {
  if (!response.success) {
    throw new Error('Chưa thể xử lý yêu cầu. Vui lòng kiểm tra thông tin và thử lại.');
  }
  return response.data;
};

export async function getAllPages<T extends { id: number }>(url: string): Promise<T[]> {
  const items = new Map<number,T>();
  for (let page = 0; ; page++) {
    const response = await apiClient.get<ApiResponse<T[] | { content: T[]; totalPages: number }>>(url, {
      params: { page, size: 1000, sort: 'id,desc' },
    });
    const data = unwrapResponse(response.data);
    if (Array.isArray(data)) return data;
    const before = items.size;
    data.content.forEach(row => items.set(row.id, row));
    if (page + 1 >= data.totalPages || !data.totalPages) return [...items.values()];
    if (items.size === before) throw new Error('Dữ liệu phân trang bị lặp. Vui lòng tải lại.');
  }
}
