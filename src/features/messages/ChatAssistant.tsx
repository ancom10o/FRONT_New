import { useState } from 'react';
import { Sparkles, X, Send } from 'lucide-react';
import { chatApi, ChatMessage, AssistantPoint } from '../../services/api/chat.api';
import { ApiError } from '../../services/api/client';

const labels: Record<string,string> = {
  answer: 'Trả lời', summary: 'Nội dung chính', personal: 'Liên quan đến bạn',
  task: 'Công việc', decision: 'Đã thống nhất', issue: 'Vấn đề còn mở',
};
const field = 'min-w-0 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs';
function day(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

type Props = { id: number; messages: ChatMessage[]; unread: number[]; close: () => void; jump: (id:number) => void };
export function ChatAssistant({id, messages, unread, close, jump}: Props) {
  const [scope, setScope] = useState(unread.length ? 'unread' : 'recent');
  const [from,setFrom] = useState(day(-6));
  const [to,setTo] = useState(day(0));
  const [first,setFirst] = useState('');
  const [last,setLast] = useState('');
  const [question,setQuestion] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [result,setResult] = useState<{points: AssistantPoint[]; query: string; ids: string}>();
  const start = scope === 'week' ? day(-6) : scope === 'dates' ? from : day(scope === 'yesterday' ? -1 : 0);
  const end = scope === 'dates' ? to : day(scope === 'yesterday' ? -1 : 0);
  const unreadIds = new Set(unread);
  const selected = scope === 'recent' ? messages.slice(-100)
    : scope === 'range' ? messages.slice(first ? messages.findIndex(m => String(m.id) === first) : 0,
        last ? messages.findIndex(m => String(m.id) === last)+1 : messages.length)
    : messages.filter(m => scope === 'unread' ? unreadIds.has(m.id)
        : start && end && m.createdAt.slice(0,10) >= start && m.createdAt.slice(0,10) <= end);
  const ids = selected.map(m => m.id);
  const disabled = busy || !ids.length || ids.length > 2000;
  const options = scope === 'range' && messages.map(m =>
    <option key={m.id} value={m.id}>{m.createdAt.slice(5,16).replace('T',' ')} · {m.senderName} · {m.content.slice(0,45)}</option>);
  async function run(query: string, refresh=false) {
    if (disabled) return;
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const response = await chatApi.assist(id,ids,query,refresh);
      setResult({points:response.points, query, ids:ids.join()});
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400
        ? 'Kiểm tra cấu hình AI hoặc chọn đoạn ngắn hơn rồi thử lại.'
        : 'Chưa lấy được kết quả AI. Hãy thử lại sau.');
    } finally { setBusy(false); }
  }
  return <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-[360px] flex-col border-l bg-white text-xs text-slate-700 shadow-lg xl:static xl:w-auto xl:min-h-0 xl:shadow-none">
    <div className="flex items-center gap-2 border-b p-4 font-semibold text-indigo-700">
      <Sparkles size={16}/> Trợ lý hội thoại
      <button aria-label="Đóng trợ lý" className="ml-auto p-1" onClick={close}><X size={16}/></button>
    </div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <fieldset disabled={busy} className="min-w-0 space-y-2" onChange={() => {setResult(undefined); setError('');}}>
        <select aria-label="Phạm vi tin nhắn" className={field} value={scope} onChange={e=>setScope(e.target.value)}>
          {!!unread.length && <option value="unread">Chưa đọc khi mở chat</option>}
          <option value="recent">100 tin gần nhất</option><option value="today">Hôm nay</option>
          <option value="yesterday">Hôm qua</option><option value="week">7 ngày qua</option>
          <option value="dates">Khoảng ngày</option><option value="range">Chọn đoạn tin nhắn</option>
        </select>
        {scope === 'dates' && <div className="flex gap-1">
          <input className={field} aria-label="Từ ngày" type="date" value={from} onChange={e=>setFrom(e.target.value)}/>
          <input className={field} aria-label="Đến ngày" type="date" value={to} onChange={e=>setTo(e.target.value)}/>
        </div>}
        {scope === 'range' && <>
          <select aria-label="Từ tin" className={field} value={first} onChange={e=>setFirst(e.target.value)}><option value="">Từ tin đầu</option>{options}</select>
          <select aria-label="Đến tin" className={field} value={last} onChange={e=>setLast(e.target.value)}><option value="">Đến tin cuối</option>{options}</select>
        </>}
        <p className="text-[11px] leading-relaxed text-slate-500">{!ids.length ? 'Không có tin trong phạm vi này.' : ids.length > 2000 ? 'Chọn tối đa 2.000 tin.' :
          ids.length + ' tin sẽ được gửi tới Claude qua DektHe khi bạn yêu cầu. Không đọc nội dung tệp.'}</p>
        <button disabled={disabled} className="w-full rounded-lg bg-indigo-600 py-2 font-semibold text-white disabled:opacity-50" onClick={()=>void run('',result?.query==='')}>
          {result?.query==='' ? 'Tóm tắt lại' : 'Tóm tắt nhanh'}
        </button>
      </fieldset>
      <div aria-live="polite" className="space-y-3">
        {busy && <p className="animate-pulse text-indigo-700">Đang tổng hợp tin nhắn…</p>}
        {error && <p className="text-red-600">{error}</p>}
        {result && <>
          {result.ids !== ids.join() && <p className="text-amber-700">Phạm vi tin đã thay đổi. Hãy chạy lại để cập nhật.</p>}
          {result.query && <p className="break-words rounded-lg bg-indigo-50 p-3">{result.query}</p>}
          {!result.points.length && <p>Chưa đủ thông tin trong đoạn đã chọn.</p>}
          {Object.entries(labels).map(([key,label]) => {
            const points = result.points.filter(p=>p.category===key);
            return points.length > 0 && <section key={key} className="space-y-2">
              <h4 className="font-bold text-slate-900">{label}</h4>
              {points.map((p,i)=><div key={i} className="break-words border-l-2 border-indigo-100 pl-2 leading-relaxed">
                {p.content}
                <div className="flex flex-wrap gap-2">{p.messageIds.map(mid=>
                  <button key={mid} onClick={()=>jump(mid)} className="text-[11px] text-indigo-600 hover:underline">↗ Tin #{mid}</button>)}</div>
              </div>)}
            </section>;
          })}
        </>}
      </div>
    </div>
    <form className="flex gap-2 border-t p-3" onSubmit={e=>{e.preventDefault(); if(question.trim()) void run(question.trim());}}>
      <input className={field} maxLength={600} placeholder="Hỏi về đoạn chat đã chọn…" value={question} onChange={e=>setQuestion(e.target.value)}/>
      <button aria-label="Gửi câu hỏi" disabled={disabled || !question.trim()} className="rounded-lg bg-indigo-600 p-2 text-white disabled:opacity-40"><Send size={16}/></button>
    </form>
  </aside>;
}
