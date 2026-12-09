import { z } from 'zod';

const isCalendarDate = (value: string) => {
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const taskSchema = z.object({
  title: z
    .string({ required_error: 'Tiêu đề công việc không được để trống' })
    .trim()
    .min(3, 'Tiêu đề công việc phải có ít nhất 3 ký tự')
    .max(150, 'Tiêu đề không được vượt quá 150 ký tự'),
  description: z
    .string()
    .max(500, 'Mô tả không quá 500 ký tự')
    .optional()
    .default(''),
  workload: z.enum(['LOW', 'MEDIUM', 'HIGH'], {
    required_error: 'Vui lòng chọn khối lượng',
  }),
  projectId: z
    .string({ required_error: 'Vui lòng chọn dự án' })
    .min(1, 'Vui lòng chọn dự án'),
  assigneeId: z.string().default(''),
  followerIds: z.array(z.string()).default([]),
  dependencyIds: z.array(z.string()).default([]),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], {
    required_error: 'Vui lòng chọn mức độ ưu tiên',
  }),
  startDate: z
    .string({ required_error: 'Ngày bắt đầu không được để trống' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng chọn ngày bắt đầu hợp lệ')
    .refine(isCalendarDate, 'Ngày bắt đầu không tồn tại trong lịch'),
  dueDate: z
    .string({ required_error: 'Hạn chót không được để trống' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng chọn hạn hoàn thành hợp lệ')
    .refine(isCalendarDate, 'Hạn hoàn thành không tồn tại trong lịch'),
}).refine((data) => data.startDate <= data.dueDate, {
  message: 'Ngày bắt đầu không được sau hạn chót',
  path: ['startDate'],
});

export type TaskFormData = z.infer<typeof taskSchema>;
