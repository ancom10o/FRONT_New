import { useDialog } from '../../hooks/useDialog';
import { displayLabel } from '../../components/common/displayLabel';
import React, { useEffect, useState } from 'react';
import { useForm, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { reassignSchema, ReassignFormData } from '../../schema/reassign.schema';
import { X, Loader2, UserCheck } from 'lucide-react';
import { Task, User } from '../../types';
import { userApi } from '../../services/api/user.api';

interface ReassignTaskModalProps {
  isOpen: boolean;
  task: Task | null;
  onClose: () => void;
  onReassignSuccess: (taskId: string, newAssigneeId: string, reason: string) => void | Promise<void>;
}

export const ReassignTaskModal: React.FC<ReassignTaskModalProps> = ({
  isOpen,
  task,
  onClose,
  onReassignSuccess,
}) => {
  const dialogRef = useDialog(isOpen && !!task, onClose);
  const [error, setError] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  useEffect(() => { userApi.getUsers().then(setUsers).catch(() => setError('Chưa thể tải danh sách nhân sự. Vui lòng mở lại để thử lại.')); }, []);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReassignFormData>({
    resolver: zodResolver(reassignSchema),
    values: {
      taskId: String(task?.id || ''),
      newAssigneeId: '',
      reason: '',
    },
  });

  const nextId = watch('newAssigneeId');
  const nextUser = users.find(user => String(user.id) === String(nextId));
  if (!isOpen || !task) return null;

  const handleFormSubmit: SubmitHandler<ReassignFormData> = async (data) => {
    setError('');
    try {
      await onReassignSuccess(data.taskId, data.newAssigneeId, data.reason);
      reset();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa thể đổi người phụ trách. Vui lòng thử lại.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Đổi người phụ trách" className="popup-panel w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">Đổi người phụ trách chính</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="my-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-xs">
          <span className="text-[11px] text-slate-400 block mb-0.5">Công việc đang xử lý:</span>
          <span className="font-bold text-slate-800 block truncate">{task.title}</span>
          <div className="text-[11px] text-slate-500 block mt-1">
            Người phụ trách
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-700">{task.assigneeName || 'Chưa phân công'}</span>
              <span aria-hidden="true">→</span>
              <strong className="text-blue-700">{nextUser?.full_name || nextUser?.name || 'Chọn người mới'}</strong>
            </div>
          </div>
        </div>

        {error && <p role="alert" className="my-2 text-xs text-red-700">{error}</p>}
        <form onSubmit={handleSubmit(handleFormSubmit)} className="flex min-h-0 flex-col gap-3">
          <div className="popup-body space-y-4">
          <input type="hidden" {...register('taskId')} />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Người chịu trách nhiệm mới <span className="text-red-500">*</span>
            </label>
            <select
              {...register('newAssigneeId')}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="">-- Chọn nhân sự thay thế --</option>
              {users
                .filter((u) => String(u.id) !== String(task.assigneeId))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.departmentName} - {displayLabel(u.role)})
                  </option>
                ))}
            </select>
            {errors.newAssigneeId && (
              <p className="text-red-500 text-[11px] mt-1 font-medium">{errors.newAssigneeId.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do chuyển giao <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              {...register('reason')}
              placeholder="Ghi rõ lý do (VD: Quá tải tiến độ, điều chuyển công tác...)"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {errors.reason && (
              <p className="text-red-500 text-[11px] mt-1 font-medium">{errors.reason.message}</p>
            )}
          </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-semibold transition"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                'Xác nhận đổi'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
