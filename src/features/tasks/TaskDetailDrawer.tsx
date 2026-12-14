import React from 'react';
import { useDialog } from '../../hooks/useDialog';
import { Edit2, LockKeyhole, Trash2, X } from 'lucide-react';
import { Task } from '../../types';
import { TaskWorkflowPanel } from './TaskWorkflowPanel';

interface Props {
  task: Task | null;
  canEdit: boolean;
  canOverrideLock?: boolean;
  onClose: () => void;
  onEdit: (task: Task) => void;
  onChanged: () => void | Promise<void>;
  onDelete: (task: Task) => void | Promise<void>;
}

export const TaskDetailDrawer: React.FC<Props> = ({ task, canEdit, canOverrideLock = false, onClose, onEdit, onChanged, onDelete }) => {
  const [deleting, setDeleting] = React.useState(false);
  const dialogRef = useDialog<HTMLElement>(!!task, onClose);
  if (!task) return null;
  const locked = !canOverrideLock && (task.status === 'DONE' || task.status === 'REVIEW');
  return <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Chi tiết Task ${task.title}`} className="flex h-full w-full max-w-2xl animate-[slideIn_.2s_ease-out] flex-col border-l border-slate-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="mt-1 text-sm font-bold text-slate-900">Chi tiết công việc</h2></div><div className="flex items-center gap-2">{canEdit && !locked && <><button type="button" onClick={() => onEdit(task)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:border-blue-200 hover:text-blue-700"><Edit2 className="h-3.5 w-3.5"/>Chỉnh sửa</button><button type="button" disabled={deleting} onClick={async () => {
          setDeleting(true);
          try { await onDelete(task); } finally { setDeleting(false); }
        }} className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5"/>Xóa</button></>}{locked && <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-500"><LockKeyhole className="h-3 w-3"/>{task.status === 'DONE' ? 'Đã khóa' : 'Đang chờ duyệt'}</span>}<button type="button" aria-label="Đóng chi tiết Công việc" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4"/></button></div></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5"><TaskWorkflowPanel taskId={task.id} taskData={task} onChanged={onChanged}/></div>
    </aside>
  </div>;
};
