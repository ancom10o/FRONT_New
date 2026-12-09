const labels: Record<string, string> = {
  avatarUrl: 'Ảnh đại diện',
  phone: 'Số điện thoại',
  dateOfBirth: 'Ngày sinh',
  gender: 'Giới tính',
  address: 'Địa chỉ',
  cccd: 'CCCD/CMND',
  departmentBusiness: 'Nghiệp vụ phòng ban',
  skills: 'Kỹ năng',
  educations: 'Học vấn',
  certifications: 'Chứng chỉ',
  languages: 'Ngoại ngữ',
  notes: 'Thông tin bổ sung',
};

const profileFields: Record<string, string> = {
  ...labels, name: 'Tên', level: 'Trình độ', school: 'Trường', major: 'Chuyên ngành',
  degree: 'Bằng cấp', startYear: 'Năm bắt đầu', endYear: 'Năm kết thúc', issuer: 'Đơn vị cấp',
  issuedDate: 'Ngày cấp', expiryDate: 'Ngày hết hạn', language: 'Ngôn ngữ', score: 'Điểm',
  skills: 'Kỹ năng', careerObjective: 'Mục tiêu nghề nghiệp', workExperience: 'Kinh nghiệm làm việc',
  cvProjects: 'Dự án đã thực hiện', technologies: 'Công nghệ', url: 'Liên kết', hobbies: 'Sở thích',
  startDate: 'Ngày bắt đầu', endDate: 'Ngày kết thúc', title: 'Tên', expireDate: 'Ngày hết hạn',
  issuedYear: 'Năm cấp', proficiency: 'Trình độ', institution: 'Cơ sở đào tạo',
  company: 'Công ty', position: 'Vị trí', description: 'Mô tả', experienceYears: 'Số năm kinh nghiệm',
  professionalSummary: 'Tóm tắt nghề nghiệp', additionalInfo: 'Thông tin khác',
};
export const fieldLabel = (key: string) => profileFields[key] ?? 'Thông tin bổ sung';

export const renderValue = (value: unknown): string => {
  if (value == null || value === '') return 'Chưa có dữ liệu';
  if (Array.isArray(value)) return value.map(renderValue).join('; ') || 'Chưa có dữ liệu';
  if (typeof value === 'object') return Object.entries(value)
    .map(([key, part]) => `${fieldLabel(key)}: ${renderValue(part)}`).join(' · ') || 'Chưa có dữ liệu';
  if (typeof value === 'number' && !Number.isFinite(value)) return 'Chưa có dữ liệu';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  return String(value);
};
