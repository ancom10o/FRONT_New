import { ChatAssistant } from './ChatAssistant';
import { Sparkles } from 'lucide-react';
import { UserAvatar } from '../../components/common/UserAvatar';
import { formatDateTime } from '../../components/common/displayLabel';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Building2, FileText, FolderKanban, Paperclip, PanelRightClose, PanelRightOpen, Search, Send } from 'lucide-react';
import { chatApi, ChatConversation, ChatMessage } from '../../services/api/chat.api';
import { userApi } from '../../services/api/user.api';
import { projectApi } from '../../services/api/project.api';
import { projectMemberApi } from '../../services/api/project-member.api';
import { useAuthStore } from '../../store/auth.store';
import { departmentApi } from '../../services/api/department.api';
import { Department, Project, User } from '../../types';

type Member = { userId: number; fullName: string; email?: string; departmentName?: string; departmentApplicable?: boolean };

const mentionSuffix = /(?:^|\s)@([\p{L}\p{M}\d_.-]+(?: +[\p{L}\p{M}\d_.-]+)*|)$/u;
const foldMention = (name: string) => name.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ');

const renderMentionedContent = (content: string, mentionNames: string[], hasMentions: boolean) => {
  const names = Array.from(new Set(mentionNames.filter(Boolean))).sort((a, b) => b.length - a.length);
  const candidates = [...(hasMentions ? ['all'] : []), ...names];
  if (!candidates.length) return content;
  const escaped = candidates.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const mentionPattern = new RegExp(`(@(?:${escaped.join('|')}))(?=$|[\\s.,!?;:])`, 'gi');
  const mentionTokens = new Set(candidates.map((name) => `@${name}`.toLocaleLowerCase()));
  const parts = content.split(mentionPattern);
  return parts.map((part, index) => mentionTokens.has(part.toLocaleLowerCase())
    ? <strong key={`${index}-${part}`} className="font-bold underline decoration-current/40 underline-offset-2">{part}</strong>
    : part);
};

export const ComingSoonMessages: React.FC = () => {
  const me = useAuthStore((s) => s.currentUser);
  const [items, setItems] = useState<ChatConversation[]>([]);
  const [selected, setSelected] = useState<ChatConversation | null>(null);
  const notificationTarget = useAuthStore((state) => state.notificationTarget);
  const setNotificationTarget = useAuthStore((state) => state.setNotificationTarget);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const senderDepartments = React.useMemo(() => {
    const names = new Map<string, string>();
    for (const user of [me, ...users]) {
      const name = (user.departmentName || user.department_name)?.trim();
      if (user.role !== 'ADMIN') names.set(String(user.id), name || 'Chưa có phòng ban');
    }
    for (const member of members) {
      const name = member.departmentName?.trim();
      if (member.departmentApplicable !== false) names.set(String(member.userId), name || 'Chưa có phòng ban');
    }
    return names;
  }, [me, users, members]);
  const [projectStatus, setProjectStatus] = useState('ALL');
  const [filter, setFilter] = useState<'ALL' | 'PROJECT' | 'DEPARTMENT' | 'DIRECT'>('ALL');
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [mentionedIds, setMentionedIds] = useState<number[]>([]);
  const [assistant, setAssistant] = useState(false);
  const [unread, setUnread] = useState<number[]>([]);
  const snapshot = useRef<ChatConversation | null>(null);
  const [details, setDetails] = useState(false);
  const [showConversationOnMobile, setShowConversationOnMobile] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const activeConversation = useRef<number | null>(null);
  const messageRevision = useRef(0);
  const conversationId = selected?.id;

  useEffect(() => {
    const list = messageListRef.current;
    if (list && followLatestRef.current) list.scrollTop = list.scrollHeight;
  }, [selected?.id, messages.length]);

  const load = () => chatApi.list().then(setItems).catch((e) => setError(e.message));

  useEffect(() => {
    load();
    const departmentId = Number(me.departmentId || me.department_id);
    if (me.role !== 'ADMIN' && departmentId) chatApi.openDepartment(departmentId).then(load).catch((e) => setError(e instanceof Error ? e.message : 'Không thể mở phòng chat phòng ban.'));
    userApi.getUsers().then(setUsers).catch(() => undefined);
    if (me.role === 'ADMIN') departmentApi.getDepartments().then(setDepartments).catch(() => setError('Không tải được phòng ban.'));
    projectApi.getProjects().then(setProjects).catch(() => setError('Không tải được trạng thái dự án.'));
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [me.id]);

  useEffect(() => {
    const targetConversationId = Number(notificationTarget?.conversationId);
    if (!targetConversationId || !items.length) return;
    const target = items.find((item) => item.id === targetConversationId);
    if (!target) return;
    void choose(target).then(() => {
      const targetMessageId = notificationTarget?.messageId;
      if (targetMessageId) {
        followLatestRef.current = false;
        window.setTimeout(() => document.getElementById(`chat-message-${targetMessageId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
      }
      setNotificationTarget(null);
    });
  }, [notificationTarget, items]);



  useEffect(() => {
    if (conversationId === undefined) return;
    let stopped = false;
    let loadingHistory = false;
    const refreshHistory = async () => {
      if (loadingHistory) return;
      loadingHistory = true;
      const revision = messageRevision.current;
      try {
        const result = await chatApi.messages(conversationId);
        if (!stopped && activeConversation.current === conversationId && revision === messageRevision.current) {
          if (notificationTarget?.messageId) followLatestRef.current = false;
          const start = snapshot.current;
          if (start?.id === conversationId) {
            setUnread(result.filter(m => String(m.senderId) !== String(me.id) &&
              (!start.lastReadAt || m.createdAt > start.lastReadAt)).map(m => m.id));
            snapshot.current = null;
          }
          setMessages(result);
        }
      } catch (error) {
        if (!stopped && activeConversation.current === conversationId) {
          setError(error instanceof Error ? error.message : 'Không thể tải tin nhắn.');
        }
      } finally {
        loadingHistory = false;
      }
    };
    void refreshHistory();
    const timer = window.setInterval(refreshHistory, 5000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [conversationId, notificationTarget?.messageId]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    if (selected.type === 'PROJECT' && selected.projectId) {
      projectMemberApi.getMembers(selected.projectId)
        .then((xs) => { if (active) setMembers(xs.map((x) => ({ userId: x.userId, fullName: x.fullName, email: x.email, departmentName: x.departmentName, departmentApplicable: x.departmentApplicable }))); })
        .catch(() => { if (active) setMembers([]); });
    } else if (selected.type === 'DEPARTMENT' && selected.departmentId) {
      setMembers(users.filter((user) => Number(user.departmentId || user.department_id) === selected.departmentId && user.status === 'ACTIVE').map((user) => ({ userId: Number(user.id), fullName: user.full_name || user.name, email: user.email, departmentName: user.departmentName || user.department_name })));
    } else setMembers([]);
    return () => { active = false; };
  }, [selected?.id, users]);

  const choose = async (conversation: ChatConversation) => {
    if (activeConversation.current !== conversation.id) {
      activeConversation.current = conversation.id;
      followLatestRef.current = true;
      setAssistant(false);
      setUnread([]);
      snapshot.current = conversation.unreadCount ? conversation : null;
      setMessages([]);
      setMembers([]);
      setText('');
      setMentionedIds([]);
    }
    setSelected({ ...conversation, unreadCount: 0 });
    setShowConversationOnMobile(true);
    setError('');
    setDetails(false);
    setQuery('');
    if (conversation.unreadCount) {
      try {
        await chatApi.markRead(conversation.id);
        setItems((xs) => xs.map((x) => x.id === conversation.id ? { ...x, unreadCount: 0 } : x));
      } catch (error) {
        if (activeConversation.current === conversation.id) {
          setError(error instanceof Error ? error.message : 'Không thể đánh dấu đã đọc.');
        }
      }
    }
  };
  const direct = async (user: User) => {
    try { const c = await chatApi.openDirect(Number(user.id)); await load(); await choose(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể tạo tin nhắn.'); }
  };
  const openDepartment = async (id: number) => {
    try { const c = await chatApi.openDepartment(id); await load(); await choose(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không mở được nhóm phòng ban.'); }
  };
  const group = async (project: Project) => {
    try { const c = await chatApi.openProject(Number(project.id)); await load(); await choose(c); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể mở nhóm dự án.'); }
  };
  const send = async () => {
    if (!selected || !text.trim()) return;
    try {
      const message = await chatApi.send(selected.id, text, mentionedIds);
      if (activeConversation.current === selected.id) {
        messageRevision.current += 1;
        setMessages((xs) => xs.some((item) => item.id === message.id) ? xs : [...xs, message]);
        setText((draft) => draft === text ? '' : draft);
        setMentionedIds((ids) => ids === mentionedIds ? [] : ids);
      }
      void load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi tin nhắn.'); }
  };
  const upload = async (file: File) => {
    if (!selected) return;
    try {
      const message = await chatApi.send(selected.id, `Đã gửi tệp: ${file.name}`);
      const attachment = await chatApi.upload(message.id, file);
      if (activeConversation.current === selected.id) {
        messageRevision.current += 1;
        const uploaded = { ...message, attachments: [attachment] };
        setMessages((xs) => xs.some((item) => item.id === message.id)
          ? xs.map((item) => item.id === message.id ? uploaded : item)
          : [...xs, uploaded]);
      }
      void load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi tệp.'); }
  };

  const term = query.toLowerCase().trim();
  const statuses = new Map(projects.map(p => [String(p.id), p.status]));
  const completed = (id?: number) => statuses.get(String(id)) === 'COMPLETED';
  const matchesStatus = (id: string | number | undefined) =>
    filter !== 'PROJECT' || projectStatus === 'ALL' || statuses.get(String(id)) === projectStatus;
  const shown = items.filter(x => filter === 'ALL' || (x.type === filter && matchesStatus(x.projectId)));
  const foundUsers = users.filter((x) => String(x.id) !== String(me.id) && `${x.full_name || x.name} ${x.email}`.toLowerCase().includes(term)).slice(0, 5);
  const availableGroups = me.role === 'ADMIN' ? [
    ...departments.map(d => ({ key: 'd'+d.id, name: d.name, type: 'DEPARTMENT', open: () => openDepartment(Number(d.id)) })),
    ...projects.filter(p => matchesStatus(p.id)).map(p => ({ key: 'p'+p.id, name: p.name, type: 'PROJECT', open: () => group(p) })),
  ] : [];
  const existing = new Set(items.map(c => c.type === 'PROJECT' ? 'p'+c.projectId : 'd'+c.departmentId));
  const unopened = availableGroups.filter(g => !existing.has(g.key) && (filter === 'ALL' || filter === g.type));
  const foundProjects = projects.filter((x) => matchesStatus(x.id) && x.name.toLowerCase().includes(term)).slice(0, 5);
  const files = messages.flatMap((m) => m.attachments.map((a) => ({ ...a, message: m })));
  const mentionQuery = selected?.type === 'PROJECT' || selected?.type === 'DEPARTMENT' ? (text.match(mentionSuffix)?.[1] ?? null) : null;
  const mentionTerm = foldMention(mentionQuery ?? '');
  const mentionCandidates = mentionQuery === null ? [] : members.filter(m =>
    String(m.userId) !== String(me.id) && foldMention(m.fullName).includes(mentionTerm)
  ).slice(0, 6);
  const showAllMention = 'all'.startsWith(mentionTerm);
  const applyMention = (name: string, ids: number[]) => {
    setText((value) => value.replace(mentionSuffix, (match) => match.startsWith(' ') ? ` @${name} ` : `@${name} `));
    setMentionedIds((current) => Array.from(new Set([...current, ...ids])));
  };

  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
    <div className="grid min-h-0 flex-1 grid-rows-1 lg:grid-cols-[310px_minmax(0,1fr)]">
      <aside aria-label="Danh sách hội thoại" className={`min-h-0 min-w-0 flex-col border-r border-slate-100 bg-slate-50/70 p-4 lg:flex ${showConversationOnMobile ? 'hidden' : 'flex'}`}>
        <div className="grid grid-cols-[1fr_1.35fr_1fr_1fr] gap-1 rounded-xl bg-slate-200 p-1">{([['ALL', 'Tất cả'], ['DEPARTMENT', 'Phòng ban'], ['PROJECT', 'Dự án'], ['DIRECT', 'Riêng']] as const).map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={`rounded-lg whitespace-nowrap px-1 py-2 text-[11px] sm:text-xs font-semibold ${filter === id ? 'bg-white text-blue-700' : 'text-slate-500'}`}>{label}</button>)}</div>
        {filter === 'PROJECT' && (
          <select aria-label="Trạng thái dự án" value={projectStatus} onChange={e => setProjectStatus(e.target.value)}
            className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PLANNING">Đang lập kế hoạch</option>
            <option value="ACTIVE">Đang thực hiện</option>
            <option value="FROZEN">Tạm dừng</option>
            <option value="COMPLETED">Đã hoàn thành</option>
            <option value="ARCHIVED">Đã lưu trữ</option>
          </select>
        )}
        <div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm người hoặc dự án..." className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 text-sm"/>
          {term && <div className="absolute z-20 mt-1 max-h-[min(16rem,32dvh)] w-full overflow-y-auto overscroll-contain rounded-xl border bg-white p-1 shadow-xl"><p className="px-2 pt-1 text-xs text-slate-400">NGƯỜI DÙNG</p>{foundUsers.map((u) => <button className="flex w-full gap-2 p-2 text-left text-sm hover:bg-blue-50" key={u.id} onClick={() => void direct(u)}><UserAvatar id={u.id} name={u.full_name || u.name} className="h-7 w-7 bg-blue-100 text-blue-600"/>{u.full_name || u.name}</button>)}<p className="px-2 pt-1 text-xs text-slate-400">DỰ ÁN</p>{foundProjects.map((p) => <button className="flex w-full gap-2 p-2 text-left text-sm hover:bg-blue-50" key={p.id} onClick={() => void group(p)}><FolderKanban className="h-4 w-4 text-blue-600"/>{p.name}</button>)}
          {availableGroups.filter(g => g.type === 'DEPARTMENT' && g.name.toLowerCase().includes(term)).map(g =>
            <button key={g.key} onClick={g.open} className="flex w-full gap-2 p-2 text-left text-sm hover:bg-blue-50"><Building2 size={16}/>{g.name}</button>)}</div>}
        </div>
        <div className="mt-4 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1">{shown.map((c) => <button key={c.id} onClick={() => void choose(c)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left ${selected?.id === c.id ? 'bg-blue-600 text-white' : 'hover:bg-white'}`}>{c.type === 'DIRECT' ? <UserAvatar id={c.peerUserId} name={c.title} className="h-8 w-8 bg-blue-100 text-sm text-blue-600"/> : <div className="rounded-xl bg-blue-100 p-2 text-blue-600">{c.type === 'PROJECT' ? <FolderKanban className="h-4 w-4"/> : <Building2 className="h-4 w-4"/>}</div>}<span className="min-w-0 flex-1"><b className="block truncate text-sm">{c.title}</b><small className="text-xs opacity-70">{c.type === 'PROJECT' ? (completed(c.projectId) ? 'Dự án đã hoàn thành' : 'Nhóm dự án') : c.type === 'DEPARTMENT' ? 'Nhóm phòng ban' : c.subtitle}</small></span>{c.unreadCount > 0 && <span className="h-2.5 w-2.5 rounded-full bg-rose-500"/>}</button>)}
          {filter === 'PROJECT' && !shown.length && !unopened.length && <p className="p-3 text-sm text-slate-500">Không có nhóm dự án phù hợp.</p>}
          {unopened.map(g => <button key={g.key} onClick={g.open} className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-white">
            <span className="rounded-xl bg-blue-100 p-2 text-blue-600">{g.type === 'PROJECT' ? <FolderKanban size={16}/> : <Building2 size={16}/>}</span>
            <span className="min-w-0"><b className="block truncate text-sm">{g.name}</b><small>{g.type === 'PROJECT' ? (statuses.get(g.key.slice(1)) === 'COMPLETED' ? 'Dự án đã hoàn thành' : 'Nhóm dự án') : 'Nhóm phòng ban'}</small></span>
          </button>)}
        </div>
      </aside>
      <div className={`min-h-0 min-w-0 flex-col lg:flex ${showConversationOnMobile ? 'flex' : 'hidden'}`}>{selected ? <>
        <header className="flex shrink-0 items-center justify-between gap-2 border-b p-3 sm:p-5">
          <button type="button" onClick={() => { setShowConversationOnMobile(false); setDetails(false); }} aria-label="Về danh sách hội thoại" className="shrink-0 rounded-lg p-2 hover:bg-slate-100 lg:hidden"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1"><b className="block truncate text-[15px]">{selected.title}</b><p className="text-xs text-slate-400">{selected.type === 'PROJECT' ? 'Nhóm trao đổi dự án' : selected.type === 'DEPARTMENT' ? 'Nhóm trao đổi phòng ban' : selected.subtitle}</p></div><button aria-expanded={assistant} onClick={() => { setDetails(false); setAssistant(x => !x); }} className="flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"><Sparkles className="h-4 w-4"/> AI{unread.length > 0 && <span> · {unread.length} chưa đọc</span>}</button><button onClick={() => { setAssistant(false); setDetails((x) => !x); }} title="Mở thông tin hội thoại" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100">{details ? <PanelRightClose className="h-5 w-5"/> : <PanelRightOpen className="h-5 w-5"/>}</button></header>
        {selected.type === 'PROJECT' && completed(selected.projectId) && (
          <div role="status" className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <strong>Dự án đã hoàn thành.</strong> Bạn vẫn có thể xem lịch sử và gửi tin nhắn trong nhóm này.
          </div>
        )}
        <div className={`relative grid min-h-0 flex-1 ${assistant ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : details ? 'lg:grid-cols-[minmax(0,1fr)_280px]' : ''}`}><div className="flex min-h-0 min-w-0 flex-col">
          <div ref={messageListRef} onScroll={(event) => { const list = event.currentTarget; followLatestRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80; }} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-50/40 p-5">{error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}{messages.map((m) => { const mentionedIds = new Set(m.mentionedUserIds.map(String)); const mentionNames = members.filter((member) => mentionedIds.has(String(member.userId))).map((member) => member.fullName); return <div id={`chat-message-${m.id}`} key={m.id} className={`flex items-start gap-2 ${String(m.senderId) === String(me.id) ? 'justify-end' : 'justify-start'}`}><UserAvatar id={m.senderId} name={m.senderName} src={m.senderAvatarUrl} className="h-8 w-8 bg-blue-100 text-xs text-blue-700"/><div className={`min-w-0 max-w-[75%] rounded-2xl px-3 py-2 text-sm ${String(m.senderId) === String(me.id) ? 'bg-blue-600 text-white' : 'bg-white shadow-sm'}`}><span className="mb-0.5 flex flex-wrap items-baseline gap-x-1.5 break-words">
              <b className="text-xs">{m.senderName}</b>
              {senderDepartments.has(String(m.senderId)) && <span className={String(m.senderId) === String(me.id) ? 'text-[11px] text-blue-100' : 'text-[11px] text-slate-500'}>
                · {senderDepartments.get(String(m.senderId))}
              </span>}
            </span><p className="break-words whitespace-pre-wrap leading-[1.5]">{renderMentionedContent(m.content, mentionNames, m.mentionedUserIds.length > 0)}</p>{m.attachments.map((a) => <a key={a.id} href={`/api/attachments/download/${a.id}`} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 underline"><FileText className="h-3 w-3"/>{a.fileName}</a>)}<time className="mt-1 block text-[11px] opacity-[.85]">{formatDateTime(m.createdAt)}</time></div></div>; })}</div>
          <footer className="relative border-t p-4">
            {mentionQuery !== null && (showAllMention || mentionCandidates.length > 0) && <div className="absolute bottom-full left-4 z-20 mb-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"><p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Nhắc trong nhóm</p>{showAllMention && <button onMouseDown={(e) => e.preventDefault()} onClick={() => applyMention('all', members.filter((m) => String(m.userId) !== String(me.id)).map((m) => m.userId))} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-blue-50"><span className="grid h-7 w-7 place-items-center rounded-full bg-blue-100 font-bold text-blue-600">@</span><span><b>@all</b><small className="block text-xs text-slate-400">Nhắc toàn bộ thành viên</small></span></button>}{mentionCandidates.map((m) => <button key={m.userId} onMouseDown={(e) => e.preventDefault()} onClick={() => applyMention(m.fullName, [m.userId])} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-blue-50"><UserAvatar id={m.userId} name={m.fullName} className="h-7 w-7 bg-slate-100 text-slate-600"/><span><b>{m.fullName}</b>{m.departmentApplicable !== false && <small className="block text-xs text-slate-500">{m.departmentName?.trim() || 'Chưa có phòng ban'}</small>}</span></button>)}</div>}
            <div className="flex gap-2"><input ref={fileRef} type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.currentTarget.value = ''; }}/><button onClick={() => fileRef.current?.click()} className="rounded-xl border px-2 text-slate-500"><Paperclip className="h-4 w-4"/></button><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void send(); } }} placeholder={selected.type !== 'DIRECT' ? 'Nhập tin nhắn... Gõ @ để nhắc người' : 'Nhập tin nhắn...'} className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm"/><button onClick={() => void send()} className="rounded-xl bg-blue-600 px-3 text-white"><Send className="h-4 w-4"/></button></div>
          </footer>
        </div>{assistant && <ChatAssistant key={selected.id} id={selected.id} messages={messages} unread={unread} close={() => setAssistant(false)} jump={id => {
          followLatestRef.current = false;
          setAssistant(false);
          requestAnimationFrame(() => {
            const target = document.getElementById(`chat-message-${id}`);
            target?.scrollIntoView({block: 'center', behavior: 'smooth'});
            target?.animate([{backgroundColor: '#fde68a'}, {backgroundColor: 'transparent'}], 2400);
          });
        }}/>}{details && <aside className="absolute inset-y-0 right-0 z-10 w-[min(280px,85%)] min-h-0 overflow-y-auto overscroll-contain border-l border-slate-100 bg-white p-4 shadow-lg lg:static lg:w-auto lg:shadow-none"><h3 className="text-sm font-bold text-slate-800">Thông tin hội thoại</h3>{selected.type !== 'DIRECT' && <><p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">Thành viên ({members.length})</p><div className="mt-2 space-y-2">{members.map((m) => <div key={m.userId} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2"><UserAvatar id={m.userId} name={m.fullName} className="h-7 w-7 bg-blue-100 text-xs text-blue-600"/><span className="min-w-0"><b className="block truncate text-xs text-slate-700">{m.fullName}</b><small className="block truncate text-[11px] text-slate-400">{m.email}</small></span></div>)}</div></>}<p className="mt-5 text-xs font-bold uppercase tracking-wide text-slate-400">Tệp đã gửi ({files.length})</p><div className="mt-2 space-y-2">{files.map((f) => <a key={f.id} href={`/api/attachments/download/${f.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 hover:bg-blue-50"><FileText className="h-4 w-4 shrink-0 text-blue-600"/><span className="min-w-0"><b className="block truncate text-xs text-slate-700">{f.fileName}</b><small className="text-[11px] text-slate-400">{f.message.senderName}</small></span></a>)}{!files.length && <p className="py-5 text-center text-xs text-slate-400">Chưa có tệp nào.</p>}</div></aside>}</div>
      </> : <div className="grid flex-1 place-items-center text-center text-slate-400"><div><Send className="mx-auto h-7 w-7 text-blue-500"/><p className="mt-2 text-sm">Chọn một cuộc trò chuyện</p></div></div>}</div>
    </div>
  </section>;
};
