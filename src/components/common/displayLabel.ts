const labels: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  MANAGER: 'Quản lý',
  EMPLOYEE: 'Nhân viên',
  HR: 'Nhân sự',
  MEMBER: 'Thành viên',
  PROJECT_MANAGER: 'Quản lý dự án',
  PROJECT_LEADER: 'Chủ trì dự án',
  TODO: 'Cần làm',
  IN_PROGRESS: 'Đang thực hiện',
  REVIEW: 'Chờ duyệt',
  DONE: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  PLANNING: 'Đang lập kế hoạch',
  COMPLETED: 'Hoàn thành',
  FROZEN: 'Tạm dừng',
  ARCHIVED: 'Đã lưu trữ',
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  URGENT: 'Khẩn cấp',
};

export const displayLabel = (value?: string | null) => labels[value ?? ''] ?? 'Chưa xác định';

const dateOnlyFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
export function formatDate(value?: string | null) {
  const day = value?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Chưa có ngày';
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(day) ? dateOnlyFormatter.format(date) : 'Chưa có ngày';
}

export function formatDateTime(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Chưa có thời gian';
  return new Date(value).toLocaleString('vi-VN');
}

export function localDateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function finiteNumber(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
