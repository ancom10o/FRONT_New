import { X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { Task } from '../../types';
import { TaskWorkflowPanel } from './TaskWorkflowPanel';

interface Props {
  detail: Task;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}

export function TaskDetailDialog({ detail, onClose, onChanged }: Props) {
  const dialogRef = useDialog(true, onClose);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-3 sm:p-6"
      onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Chi tiết công việc"
        onClick={event => event.stopPropagation()}
        className="popup-panel max-h-full w-full max-w-5xl rounded-3xl bg-white p-6 shadow-2xl">
        <button type="button" aria-label="Đóng chi tiết" onClick={onClose} className="mb-3 self-end p-1"><X size={20}/></button>
        <div className="popup-body">
          <TaskWorkflowPanel taskId={detail.id} taskData={detail} onChanged={async () => {
            onClose();
            await onChanged();
          }}/>
        </div>
      </div>
    </div>
  );
}
