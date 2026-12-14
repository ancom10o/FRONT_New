import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const tones = {
  blue: 'bg-blue-600 hover:bg-blue-700',
  amber: 'bg-amber-700 hover:bg-amber-800',
  red: 'bg-red-600 hover:bg-red-700',
  green: 'bg-emerald-700 hover:bg-emerald-800',
};

export type Change = [label: string, before: string, after: string];
type Options = {
  title: string;
  subject: string;
  action: string;
  tone?: keyof typeof tones;
  message?: string;
  changes?: Change[];
  reasonLabel?: string;
  initialReason?: string;
  onDraft?: (value: string) => void;
};

function ConfirmDialog({ options, finish }: { options: Options; finish: (value: string | null) => void }) {
  const { title, subject, action, tone = 'blue', message, changes, reasonLabel } = options;
  const [reason, setReason] = useState(options.initialReason || '');
  const cancel = () => finish(null);
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'blue' ? Info : AlertTriangle;
  return (
    <form className="space-y-4 p-5 text-sm text-slate-700" onSubmit={event => {
      event.preventDefault();
      if (!reasonLabel || reason.trim()) finish(reasonLabel ? reason.trim() : action);
    }}>
      <div className="flex items-center gap-3">
        <span className={'shrink-0 rounded-xl p-2 text-white ' + tones[tone]}><Icon size={18}/></span>
        <h2 id="confirm-title" className="flex-1 text-base font-bold text-slate-900">{title}</h2>
        <button type="button" aria-label="Đóng xác nhận" onClick={cancel} className="rounded-lg p-1 hover:bg-slate-100"><X size={18}/></button>
      </div>
      <div id="confirm-details" className="space-y-2 break-words">
        <p className="font-semibold">{subject}</p>
        {!!changes?.length && <div className="divide-y divide-slate-200 rounded-xl bg-slate-50 px-3">
          {changes.map(([label, before, after]) => <div key={label} className="py-2">
            <p className="mb-1 text-xs text-slate-500">{label}</p>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
              <span className="min-w-0"><span className="sr-only">Hiện tại </span>{before || 'Chưa có'}</span>
              <span aria-hidden="true">→</span>
              <strong className="min-w-0 text-slate-900"><span className="sr-only">Mới </span>{after || 'Chưa có'}</strong>
            </div>
          </div>)}
        </div>}
        {message && <p className="whitespace-pre-line text-xs leading-5 text-slate-600">{message}</p>}
      </div>
      {reasonLabel && <label className="block text-xs font-semibold">{reasonLabel}
        <textarea required maxLength={1000} rows={3} value={reason} onChange={event => {
          setReason(event.target.value);
          options.onDraft?.(event.target.value);
        }} className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal"/>
      </label>}
      <div className="flex flex-wrap justify-end gap-2 text-xs font-semibold">
        <button type="button" onClick={cancel} className="rounded-xl border border-slate-200 px-4 py-2.5 hover:bg-slate-50">Hủy</button>
        <button type="submit" disabled={!!reasonLabel && !reason.trim()} className={'rounded-xl px-4 py-2.5 text-white disabled:opacity-50 ' + tones[tone]}>{action}</button>
      </div>
    </form>
  );
}

// A native modal keeps any underlying edit form inert and restores its focus on close.
let pending = false;
export function confirmAction(options: Options): Promise<string | null> {
  if (pending) return Promise.resolve(null);
  pending = true;
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'm-auto max-h-[90dvh] w-[min(28rem,92vw)] rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-900/50';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.setAttribute('aria-describedby', 'confirm-details');
    document.body.append(dialog);
    const root = createRoot(dialog);
    const finish = (value: string | null) => {
      if (!dialog.isConnected) return;
      dialog.close();
      dialog.remove();
      queueMicrotask(() => root.unmount());
      pending = false;
      resolve(value);
    };
    dialog.oncancel = event => { event.preventDefault(); finish(null); };
    dialog.onclick = event => { if (event.target === dialog) finish(null); };
    root.render(<ConfirmDialog options={options} finish={finish}/>);
    dialog.showModal();
  });
}

export const confirmDiscard = () => confirmAction({
  title: 'Bỏ thay đổi chưa lưu?', subject: 'Các thay đổi trong biểu mẫu sẽ bị mất.',
  action: 'Bỏ thay đổi', tone: 'red',
});

export const confirmDeleteTask = (subject: string) => confirmAction({
  title: 'Xóa công việc?', subject, action: 'Xóa công việc', tone: 'red',
});

export function dateChange(label: string, before?: string, after?: string): Change[] {
  const oldDate = before?.slice(0, 10) || '';
  const newDate = after?.slice(0, 10) || '';
  return oldDate === newDate ? [] : [[label, oldDate.split('-').reverse().join('/'), newDate.split('-').reverse().join('/')]];
}
