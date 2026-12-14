import { useId, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { Scope } from '../../services/api/performance.api';

const statuses: Record<string, [string, string]> = {
  ACTIVE: ['Đang làm', 'bg-blue-50 text-blue-700'],
  COMPLETED: ['Đã hoàn thành', 'bg-emerald-50 text-emerald-700'],
  PLANNING: ['Lập kế hoạch', 'bg-slate-100 text-slate-600'],
  FROZEN: ['Tạm dừng', 'bg-amber-50 text-amber-700'],
  ARCHIVED: ['Lưu trữ', 'bg-slate-100 text-slate-600'],
  CLOSED: ['Đã đóng', 'bg-slate-100 text-slate-600'],
};

function Badge({ status }: { status?: string | null }) {
  const meta = status && statuses[status];
  return meta ? <span className={'shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-medium ' + meta[1]}>{meta[0]}</span> : null;
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();

export function ProjectFilter({ scopes, value, select, departments=false }: { departments?:boolean; scopes: Scope[]; value: string; select: (key: string) => void }) {
  const id = useId();
  const noun = departments ? 'phòng ban' : 'dự án';
  const [query, setQuery] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const selected = scopes.find(s => s.key === value);
  const open = query !== null;
  const words = normalize(query ?? '').split(/\s+/);
  const options = scopes.filter(s => {
    const text = normalize(s.name + ' ' + (statuses[s.status ?? '']?.[0] ?? ''));
    return words.every(w => text.includes(w));
  });
  function edit(text: string | null) {
    setQuery(text);
    setIndex(0);
  }
  function choose(scope: Scope) {
    edit(null);
    select(scope.key);
  }

  return <div className="flex w-full min-w-0 items-center gap-3 sm:max-w-md">
    <label htmlFor={id} className="shrink-0 whitespace-nowrap font-semibold text-slate-600">{departments ? 'Phòng ban' : 'Dự án'}</label>
    <div className="relative min-w-0 flex-1">
      <div onClick={() => { if (!open) document.getElementById(id)?.focus(); }} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
        <Search className="shrink-0 text-slate-400" size={15} />
        <input id={id} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={open}
          aria-controls={id+'-list'} aria-activedescendant={open && options[index] ? id+'-'+index : undefined}
          className="min-w-0 flex-1 truncate bg-transparent py-2 text-xs outline-none"
          placeholder={'Tìm '+noun+'...'} value={query ?? selected?.name ?? ''} title={selected?.name}
          onFocus={() => edit('')} onClick={() => { if (!open) edit(''); }}
          onBlur={() => edit(null)} onChange={e => edit(e.target.value)}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape' && open) { e.stopPropagation(); edit(null); }
            if (e.key === 'Enter' && open) {
              e.preventDefault();
              if (options[index]) choose(options[index]);
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) return edit('');
              if (!options.length) return;
              const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
              setIndex(next);
              document.getElementById(id+'-'+next)?.scrollIntoView({block:'nearest'});
            }
          }} />
        {!open && <Badge status={selected?.status} />}
        <label htmlFor={id} className="cursor-pointer text-slate-400" aria-hidden="true"><ChevronDown size={15}/></label>
      </div>
      {open && <ul id={id+'-list'} role="listbox" aria-label={'Gợi ý '+noun}
        className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border bg-white p-1 shadow-lg"
        onMouseDown={e => e.preventDefault()}>
        {options.map((s,i) => <li key={s.key} id={id+'-'+i} role="option" aria-selected={s.key === value}
          onClick={() => choose(s)} onMouseMove={() => setIndex(i)}
          className={'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 '+(index === i ? 'bg-blue-50' : '')}>
          <span className="min-w-0 break-words">{s.name}</span><Badge status={s.status}/>
        </li>)}
        {!options.length && <li role="presentation" className="p-3 text-slate-500">Không tìm thấy {noun}</li>}
      </ul>}
    </div>
  </div>;
}

