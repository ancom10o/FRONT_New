import React, { useEffect, useRef, useState } from 'react';
import { FileText, FolderKanban, Paperclip, PanelRightClose, PanelRightOpen, Search, Send, UserRound } from 'lucide-react';
import { chatApi, ChatConversation, ChatMessage } from '../../services/api/chat.api';
import { userApi } from '../../services/api/user.api';
import { projectApi } from '../../services/api/project.api';
import { projectMemberApi } from '../../services/api/project-member.api';
import { useAuthStore } from '../../store/auth.store';
import { Project, User } from '../../types';

type Member = { userId: number; fullName: string; email?: string };

export const ComingSoonMessages: React.FC = () => {
  const me = useAuthStore((s) => s.currentUser);
  const [items, setItems] = useState<ChatConversation[]>([]);
  const [selected, setSelected] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'PROJECT' | 'DIRECT'>('ALL');
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [mentionedIds, setMentionedIds] = useState<number[]>([]);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => chatApi.list().then(setItems).catch((e) => setError(e.message));

  useEffect(() => {
    load();
    Promise.all([userApi.getUsers(), projectApi.getProjects()]).then(([u, p]) => {
      setUsers(u.filter((x) => String(x.id) !== String(me.id)));
      setProjects(p);
    });
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [me.id]);

  useEffect(() => {
    if (!selected) return;
    chatApi.messages(selected.id).then(setMessages).catch((e) => setError(e.message));
    if (selected.type === 'PROJECT' && selected.projectId) {
      projectMemberApi.getMembers(selected.projectId)
        .then((xs) => setMembers(xs.map((x) => ({ userId: x.userId, fullName: x.fullName, email: x.email }))))
        .catch(() => setMembers([]));
    } else setMembers([]);
    setMentionedIds([]);
  }, [selected?.id]);

  const choose = async (conversation: ChatConversation) => {
    setSelected({ ...conversation, unreadCount: 0 });
    setDetails(false);
    setQuery('');
    if (conversation.unreadCount) {
      await chatApi.markRead(conversation.id);
      setItems((xs) => xs.map((x) => x.id === conversation.id ? { ...x, unreadCount: 0 } : x));
    }
  };
  const direct = async (user: User) => {
    try { const c = await chatApi.openDirect(Number(user.id)); await load(); await choose(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể tạo tin nhắn.'); }
  };
  const group = async (project: Project) => {
    try { const c = await chatApi.openProject(Number(project.id)); await load(); await choose(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể mở nhóm dự án.'); }
  };
  const send = async () => {
    if (!selected || !text.trim()) return;
    try {
      const message = await chatApi.send(selected.id, text, mentionedIds);
      setMessages((xs) => [...xs, message]);
      setText(''); setMentionedIds([]); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi tin nhắn.'); }
  };
  const upload = async (file: File) => {
    if (!selected) return;
    try {
      const message = await chatApi.send(selected.id, `Đã gửi tệp: ${file.name}`);
      const attachment = await chatApi.upload(message.id, file);
      setMessages((xs) => [...xs, { ...message, attachments: [attachment] }]); load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi tệp.'); }
  };

  const term = query.toLowerCase().trim();
  const shown = items.filter((x) => filter === 'ALL' || x.type === filter);
  const foundUsers = users.filter((x) => `${x.full_name || x.name} ${x.email}`.toLowerCase().includes(term)).slice(0, 5);
  const foundProjects = projects.filter((x) => x.name.toLowerCase().includes(term)).slice(0, 5);
  const files = messages.flatMap((m) => m.attachments.map((a) => ({ ...a, message: m })));
  const mentionQuery = selected?.type === 'PROJECT' ? (text.match(/(?:^|\s)@([^\s@]*)$/)?.[1] ?? null) : null;
  const mentionCandidates = mentionQuery === null ? [] : members.filter((m) => m.fullName.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 6);
  const applyMention = (name: string, ids: number[]) => {
    setText((value) => value.replace(/(?:^|\s)@([^\s@]*)$/, (match) => match.startsWith(' ') ? ` @${name} ` : `@${name} `));
    setMentionedIds((current) => Array.from(new Set([...current, ...ids])));
  };

  return <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
    <div className="grid min-h-[650px] lg:grid-cols-[310px_1fr]">
      <aside className="border-r border-slate-100 bg-slate-50/70 p-4">
        <h2 className="text-base font-bold">Tin nhắn</h2><p className="mt-1 text-[11px] text-slate-400">Trao đổi theo dự án hoặc cá nhân</p>
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1">{([['ALL', 'Chung'], ['PROJECT', 'Dự án'], ['DIRECT', 'Riêng']] as const).map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={`rounded-lg px-1 py-2 text-[10px] font-semibold ${filter === id ? 'bg-white text-blue-700' : 'text-slate-500'}`}>{label}</button>)}</div>
        <div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm người hoặc dự án..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 text-xs"/>
          {term && <div className="absolute z-20 mt-1 w-full rounded-xl border bg-white p-1 shadow-xl"><p className="px-2 pt-1 text-[10px] text-slate-400">NGƯỜI DÙNG</p>{foundUsers.map((u) => <button className="flex w-full gap-2 p-2 text-left text-xs hover:bg-blue-50" key={u.id} onClick={() => void direct(u)}><UserRound className="h-4 w-4 text-blue-600"/>{u.full_name || u.name}</button>)}<p className="px-2 pt-1 text-[10px] text-slate-400">DỰ ÁN</p>{foundProjects.map((p) => <button className="flex w-full gap-2 p-2 text-left text-xs hover:bg-blue-50" key={p.id} onClick={() => void group(p)}><FolderKanban className="h-4 w-4 text-blue-600"/>{p.name}</button>)}</div>}
        </div>
        <div className="mt-4 space-y-1">{shown.map((c) => <button key={c.id} onClick={() => void choose(c)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left ${selected?.id === c.id ? 'bg-blue-600 text-white' : 'hover:bg-white'}`}><div className="rounded-xl bg-blue-100 p-2 text-blue-600">{c.type === 'PROJECT' ? <FolderKanban className="h-4 w-4"/> : <UserRound className="h-4 w-4"/>}</div><span className="min-w-0 flex-1"><b className="block truncate text-xs">{c.title}</b><small className="text-[10px] opacity-70">{c.type === 'PROJECT' ? 'Nhóm dự án' : c.subtitle}</small></span>{c.unreadCount > 0 && <span className="h-2.5 w-2.5 rounded-full bg-rose-500"/>}</button>)}</div>
      </aside>
      <main className="flex min-h-[500px] min-w-0 flex-col">{selected ? <>
        <header className="flex items-center justify-between border-b p-5"><div><b className="text-sm">{selected.title}</b><p className="text-[11px] text-slate-400">{selected.type === 'PROJECT' ? 'Nhóm trao đổi dự án' : selected.subtitle}</p></div><button onClick={() => setDetails((x) => !x)} title="Mở thông tin hội thoại" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100">{details ? <PanelRightClose className="h-5 w-5"/> : <PanelRightOpen className="h-5 w-5"/>}</button></header>
        <div className={`grid flex-1 min-h-0 ${details ? 'lg:grid-cols-[minmax(0,1fr)_280px]' : ''}`}><div className="flex min-h-0 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-5">{error && <p className="rounded bg-red-50 p-2 text-xs text-red-700">{error}</p>}{messages.map((m) => <div key={m.id} className={`flex ${String(m.senderId) === String(me.id) ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[75%] rounded-2xl px-3 py-2 text-xs ${String(m.senderId) === String(me.id) ? 'bg-blue-600 text-white' : 'bg-white shadow-sm'}`}><b className="block text-[10px] opacity-70">{m.senderName}</b><p>{m.content}</p>{m.attachments.map((a) => <a key={a.id} href={`/api/attachments/download/${a.id}`} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 underline"><FileText className="h-3 w-3"/>{a.fileName}</a>)}<time className="mt-1 block text-[9px] opacity-70">{new Date(m.createdAt).toLocaleString('vi-VN')}</time></div></div>)}</div>
          <footer className="relative border-t p-4">
            {mentionQuery !== null && <div className="absolute bottom-full left-4 z-20 mb-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"><p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Nhắc trong nhóm</p><button onMouseDown={(e) => e.preventDefault()} onClick={() => applyMention('all', members.filter((m) => String(m.userId) !== String(me.id)).map((m) => m.userId))} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50"><span className="grid h-7 w-7 place-items-center rounded-full bg-blue-100 font-bold text-blue-600">@</span><span><b>@all</b><small className="block text-[10px] text-slate-400">Nhắc toàn bộ thành viên</small></span></button>{mentionCandidates.filter((m) => String(m.userId) !== String(me.id)).map((m) => <button key={m.userId} onMouseDown={(e) => e.preventDefault()} onClick={() => applyMention(m.fullName, [m.userId])} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50"><span className="grid h-7 w-7 place-items-center rounded-full bg-slate-100 font-bold text-slate-600">{m.fullName.charAt(0)}</span><span><b>{m.fullName}</b><small className="block text-[10px] text-slate-400">{m.email}</small></span></button>)}</div>}
            <div className="flex gap-2"><input ref={fileRef} type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.currentTarget.value = ''; }}/><button onClick={() => fileRef.current?.click()} className="rounded-xl border px-2 text-slate-500"><Paperclip className="h-4 w-4"/></button><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void send(); } }} placeholder={selected.type === 'PROJECT' ? 'Nhập tin nhắn... Gõ @ để nhắc người' : 'Nhập tin nhắn...'} className="flex-1 rounded-xl border px-3 py-2 text-xs"/><button onClick={() => void send()} className="rounded-xl bg-blue-600 px-3 text-white"><Send className="h-4 w-4"/></button></div>
          </footer>
        </div>{details && <aside className="border-l border-slate-100 bg-white p-4"><h3 className="text-xs font-bold text-slate-800">Thông tin hội thoại</h3>{selected.type === 'PROJECT' && <><p className="mt-4 text-[10px] font-bold uppercase tracking-wide text-slate-400">Thành viên ({members.length})</p><div className="mt-2 space-y-2">{members.map((m) => <div key={m.userId} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-600">{m.fullName.charAt(0)}</span><span className="min-w-0"><b className="block truncate text-[11px] text-slate-700">{m.fullName}</b><small className="block truncate text-[9px] text-slate-400">{m.email}</small></span></div>)}</div></>}<p className="mt-5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Tệp đã gửi ({files.length})</p><div className="mt-2 space-y-2">{files.map((f) => <a key={f.id} href={`/api/attachments/download/${f.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 hover:bg-blue-50"><FileText className="h-4 w-4 shrink-0 text-blue-600"/><span className="min-w-0"><b className="block truncate text-[11px] text-slate-700">{f.fileName}</b><small className="text-[9px] text-slate-400">{f.message.senderName}</small></span></a>)}{!files.length && <p className="py-5 text-center text-[11px] text-slate-400">Chưa có tệp nào.</p>}</div></aside>}</div>
      </> : <div className="grid flex-1 place-items-center text-center text-slate-400"><div><Send className="mx-auto h-7 w-7 text-blue-500"/><p className="mt-2 text-xs">Chọn một cuộc trò chuyện</p></div></div>}</main>
    </div>
  </section>;
};
