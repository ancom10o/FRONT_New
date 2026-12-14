import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { AppNotification, notificationApi } from '../../services/api/notification.api';

export function NotificationBell({ onOpen }: { onOpen: (item: AppNotification) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const revision = useRef(0);
  const writing = useRef(false);
  const unread = items.filter(item => !item.read).length;

  const refresh = useCallback(async () => {
    if (writing.current || document.hidden) return;
    const request = ++revision.current;
    try {
      const list = await notificationApi.getMine();
      if (request !== revision.current) return;
      setItems(list);
      setLoaded(true);
      setLoadError(false);
    } catch {
      if (request === revision.current) setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      revision.current++;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  async function markRead(id?: number) {
    if (writing.current) return;
    writing.current = true;
    const request = ++revision.current;
    setSaving(true);
    setError('');
    try {
      if (id === undefined) await notificationApi.markAllRead();
      else await notificationApi.markRead(id);
      if (request !== revision.current) return;
      setItems(current => current.map(item =>
        id === undefined || item.id === id ? { ...item, read: true } : item));
    } catch {
      setError('Chưa thể đánh dấu đã đọc. Vui lòng thử lại.');
    } finally {
      writing.current = false;
      setSaving(false);
      if (request === revision.current) void refresh();
    }
  }

  return <div ref={root}>
    <button type="button" title="Thông báo" aria-label={`Thông báo, ${unread} chưa đọc`} aria-expanded={open}
      onClick={() => { if (!open) void refresh(); setOpen(!open); }}
      className="relative rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50">
      <Bell className="h-4 w-4" />
      {unread > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-4 text-white">
        {unread > 99 ? '99+' : unread}
      </span>}
    </button>
    {open && <div className="fixed right-4 top-[76px] z-50 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
        <b className="text-sm text-slate-800">Thông báo</b>
        <button type="button" disabled={saving || !unread} onClick={() => void markRead()}
          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:text-slate-400">
          <CheckCheck size={15}/>{saving ? 'Đang cập nhật…' : 'Đánh dấu tất cả đã đọc'}
        </button>
      </div>
      {error && <p role="alert" className="p-3 text-xs text-red-700">{error}</p>}
      {loadError && <p role="alert" className="p-3 text-xs text-red-700">Không tải được thông báo. <button onClick={() => void refresh()} className="underline">Thử lại</button></p>}
      <div className="max-h-[min(24rem,65dvh)] overflow-y-auto">
        {items.map(item => <button key={item.id} type="button" disabled={saving}
          onClick={() => { if (!item.read) void markRead(item.id); setOpen(false); onOpen(item); }}
          className={`block w-full border-b border-slate-50 p-3 text-left hover:bg-slate-50 ${item.read ? '' : 'bg-blue-50/50'}`}>
          <div className={`text-xs text-slate-800 ${item.read ? 'font-medium' : 'font-bold'}`}>{item.title}</div>
          <p className="mt-1 text-[11px] leading-4 text-slate-500">{item.message}</p>
          <time className="mt-1 block text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString('vi-VN')}</time>
        </button>)}
        {!items.length && !loadError && <p className="p-8 text-center text-xs text-slate-400">{loaded ? 'Chưa có thông báo.' : 'Đang tải thông báo…'}</p>}
      </div>
    </div>}
  </div>;
}
