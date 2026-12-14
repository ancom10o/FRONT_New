import { TaskDetailDialog } from '../tasks/TaskDetailDialog';
import { taskApi } from '../../services/api/task.api';
import { Task } from '../../types';
import { useEffect, useState } from 'react';
import { ArrowRight, ChartNoAxesCombined, Printer, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { ApiError } from '../../services/api/client';
import { performanceApi as api, Area, Staff, Group, HistoryItem, Insight, Load, Period, Range, Report, Scope } from '../../services/api/performance.api';
import { dateKey } from './metrics';
import { rowAction } from '../../components/common/rowAction';
import './performance.css';

const short = (value:string) => value.slice(0,10).split('-').reverse().join('/');
const dates = (p:{start:string; end:string}) => short(p.start)+' – '+short(p.end);
const rate = (a:number,b:number) => b ? Math.round(a/b*100) : null;
const percent = (n:number|null) => n === null ? '—' : n+'%';
const utilization = (v:Load|null) => v ? rate(v.units,v.capacity) : null;
const punctual = (v:Period) => rate(v.onTime,v.onTime+v.delayed);
const label = (scope:Scope) => (scope.key.startsWith('D:')?'Phòng ban · ':scope.key.startsWith('P:')?'Dự án · ':'') + scope.name;
const box = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const field = 'min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800';
const message = (e:unknown) => e instanceof Error ? e.message : 'Không tải được dữ liệu.';
const defaults = () => {
  const end = dateKey();
  const d = new Date(end);
  d.setUTCDate(d.getUTCDate()-29);
  return {start:d.toISOString().slice(0,10),end};
};

export function InsightPreview({area}:{area:Area}) {
  const {currentUser, setActiveTab} = useAuthStore();
  const [last,setLast] = useState<HistoryItem>();
  const [scope,setScope] = useState<Scope>();
  useEffect(()=>{
    if (currentUser.role==='EMPLOYEE') return;
    let active=true;
    api.scopes(area).then(async scopes=>{
      if (!active || !scopes.length) return;
      setScope(scopes[0]);
      const history=await api.history(scopes[0].key);
      if(active) setLast(history[0]);
    }).catch(()=>undefined);
    return ()=>{active=false;};
  },[currentUser.id,currentUser.role,area]);
  if (!scope) return null;
  return <button onClick={()=>setActiveTab(area==='PROJECTS'?'project-report':'people-report')} className="flex w-full items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-left text-xs text-indigo-900 hover:border-indigo-400">
    <Sparkles className="shrink-0" size={20}/>
    <span className="min-w-0 flex-1"><b>{area==='PROJECTS'?'Tiến độ dự án':'Hiệu suất nhân sự'} · {label(scope)} {last && ' · '+dates(last)}</b>
      <span className="mt-1 block line-clamp-2">{last?.summary || (area==='PROJECTS'?'Xem tiến độ và phân tích rủi ro bằng AI':'Xem phân bổ công việc và phân tích tải bằng AI')}</span>
    </span><ArrowRight size={17}/>
  </button>;
}

function preset(key:string) {
  const end=dateKey();
  const d=new Date(end);
  if(key==='month') return {start:end.slice(0,8)+'01',end};
  if(key==='last') {
    d.setUTCDate(0);
    const last=d.toISOString().slice(0,10);
    return {start:last.slice(0,8)+'01',end:last};
  }
  d.setUTCDate(d.getUTCDate()-Number(key)+1);
  return {start:d.toISOString().slice(0,10),end};
}

function ProjectRisks({report:r}:{report:Report}) {
  const l=r.load;
  return <section className={box}>
    <h3 className="mb-4 font-bold">Rủi ro bàn giao · {short(r.period.end)}</h3>
    {l ? <div className="space-y-4">
      {([['Quá hạn',l.late,'bg-rose-500'],['Chưa phân công',l.unassigned,'bg-amber-500'],
        ['Chờ duyệt',l.review,'bg-indigo-500'],['Còn phụ thuộc',r.waitingDependencies,'bg-cyan-600']] as const).map(([name,n,tone])=>
        <div key={name}>
          <div className="mb-1 flex justify-between text-xs"><span>{name}</span><b>{n==null?'—':n+' / '+l.open+' việc mở'}</b></div>
          <div className="h-2 rounded bg-slate-100"><div className={'h-full rounded '+tone} style={{width:(rate(n??0,l.open)??0)+'%'}}/></div>
        </div>)}
      <p className="text-xs text-slate-600">{l.people} thành viên · {l.units} điểm tải</p>
    </div> : <p className="text-sm text-slate-500">Chưa có dữ liệu việc mở cuối kỳ.</p>}
    {r.period.delayed>0 && <p className="mt-3 text-xs text-rose-700">Việc xong trễ trong nhóm đã chọn trễ trung bình {(r.period.lateDays/r.period.delayed).toFixed(1)} ngày.</p>}
  </section>;
}

function StaffTable({staff}:{staff:Staff[]}) {
  const [expanded,setExpanded]=useState<number>();
  const [filter,setFilter]=useState('all');
  const rows=staff.filter(s=>filter==='all'||(filter==='over'?s.units>s.capacity:s.units<s.capacity));
  return <section className={box}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Tải công việc từng người · {rows.length}</h3>
      <select aria-label="Lọc mức tải" className={field} value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">Tất cả nhân sự</option><option value="over">Vượt tải</option><option value="free">Còn năng lực</option>
      </select>
    </div>
    <div className="mt-3 max-h-96 overflow-auto print:max-h-none print:overflow-visible">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-slate-50 text-slate-600"><tr>{['Nhân sự','Được giao','Hoàn thành','Đúng hạn','Việc mở','Tải hiện tại'].map(title=>
          <th key={title} className="whitespace-nowrap p-3">{title}</th>)}</tr></thead>
        {rows.map(s=>{
          const active=expanded===s.id;
          const used=rate(s.units,s.capacity);
          return <tbody key={s.id} className="border-t border-slate-100">
            <tr {...rowAction('Chi tiết tải của '+s.name,()=>setExpanded(active?undefined:s.id))} aria-expanded={active} className="cursor-pointer hover:bg-blue-50">
              <td className="p-3 font-semibold text-blue-700">{s.name}</td>
              <td className="p-3">{s.assigned}</td><td className="p-3">{s.completed}</td>
              <td className="p-3">{percent(rate(s.onTime,s.onTime+s.delayed))}</td>
              <td className="p-3">{s.open}</td>
              <td className="min-w-36 p-3">{s.units}/{s.capacity} · {percent(used)}
                <div className="mt-1 h-1.5 rounded bg-slate-100"><div className={'h-full rounded '+(s.units>s.capacity?'bg-rose-500':'bg-teal-500')} style={{width:Math.min(100,used??0)+'%'}}/></div>
              </td>
            </tr>
            {active && <tr><td colSpan={6} className="bg-blue-50 p-3">
              {s.onTime} đúng hạn · {s.delayed} xong trễ · {s.units>s.capacity?'Vượt '+(s.units-s.capacity):'Còn '+(s.capacity-s.units)} điểm tải
            </td></tr>}
          </tbody>;
        })}
      </table>
      {!rows.length && <p className="p-4 text-center text-slate-500">Không có nhân sự ở mức tải này.</p>}
    </div>
  </section>;
}

function Comparison({r,people}:{r:Report;people:boolean}) {
  const a=r.period, b=r.previous;
  const l=r.load;
  const stats=people ? [
    ['Nhân sự hoạt động',l?.people ?? '—','text-blue-700'],
    ['Sử dụng năng lực',percent(utilization(l)),'text-indigo-700'],
    ['Hoàn thành đúng hạn',percent(punctual(a)),'text-teal-700'],
    ['Người vượt tải',l?.overloaded ?? '—','text-rose-600'],
  ] : [
    ['Tiến độ trong kỳ',percent(rate(a.completed,a.created)),'text-blue-700'],
    ['Chờ duyệt',a.review,'text-indigo-700'],
    ['Chưa giao',a.created-a.assigned,'text-amber-700'],
    ['Đang quá hạn',a.openLate,'text-rose-600'],
  ];
  const usage=utilization(l);
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([name,value,tone])=>
      <div key={name} className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <p className="text-xs font-medium text-slate-500">{name}</p>
        <b className={'mt-1 block text-2xl '+tone}>{value}</b>
      </div>)}</div>
    <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
      <section className={box}>
        <h3 className="font-bold">{people?'Việc được giao theo kỳ tạo':'Tiến độ theo kỳ tạo'}</h3>
        <div className="my-4 flex flex-wrap gap-4 text-xs text-slate-600">
          {[a,b].map((p,i)=><span key={i} className="flex items-center gap-2"><i className={'h-2.5 w-2.5 rounded-sm '+(i?'bg-slate-300':'bg-blue-600')}/>{dates(p)}</span>)}
        </div>
        <div className="space-y-2">
          {([['created','Tổng việc'],['completed','Hoàn thành'],['onTime','Đúng hạn'],['delayed','Xong trễ'],['openLate','Quá hạn'],['review','Chờ duyệt']] as const).map(([key,title])=>
            <div key={key} className="flex items-center gap-2 text-xs">
              <span className="w-24">{title}</span>
              <div className="flex-1">{[a,b].map((v,i)=><div key={i} className="flex items-center gap-2">
                <div className="flex-1 rounded bg-slate-50"><div style={{width:(100*v[key]/Math.max(1,a.created,b.created))+'%'}} className={'h-2 rounded '+(i?'bg-slate-300':'bg-blue-600')}/></div>
                <b className="w-8 text-right">{v[key]}</b>
              </div>)}</div>
            </div>)}
        </div>
        {!!a.unknown && <p className="mt-2 text-xs text-amber-700">{a.unknown} việc thiếu mốc tính đúng hạn</p>}
      </section>
      {!people ? <ProjectRisks report={r}/> : <section className={box}>
        <h3 className="flex justify-between font-bold">Tải nguồn lực <span className="text-xs font-normal text-slate-500">{short(a.end)}</span></h3>
        {!l ? <p className="py-14 text-center text-slate-500">Chưa có dữ liệu tải ngày này</p> : <>
          <div className="my-5 flex flex-wrap items-center justify-around gap-4">
            <div className="grid h-32 w-32 place-items-center rounded-full" style={{background:'conic-gradient('+(usage!==null && usage>100?'#e11d48':'#0d9488')+' '+Math.min(100,usage??0)+'%, #eef2f7 0)'}}>
              <div className="grid h-24 w-24 place-content-center rounded-full bg-white text-center">
                <b className="text-xl">{percent(usage)}</b><span className="text-[11px] text-slate-500">{l.units}/{l.capacity} điểm</span>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-slate-800">{l.people} nhân sự</div>
              <div className="text-rose-700">{l.overloaded} người vượt tải</div>
              {l.overloaded>0 && <div>Vượt TB {(l.excess/l.overloaded).toFixed(1)} điểm/người</div>}
              {r.priorLoad && <div>Kỳ trước {percent(utilization(r.priorLoad))}</div>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">{[['Việc mở',l.open],['Quá hạn',l.late],['Chờ duyệt',l.review],['Điểm vượt tải',l.excess]].map(([k,v])=>
            <div key={k} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs">{k}<b>{v}</b></div>)}</div>
          {!!l.inactiveUnits && <p className="mt-2 text-xs text-amber-700">{l.inactiveUnits} điểm ngoài nhóm hoạt động</p>}
        </>}
      </section>}
    </div>
    <details className="text-xs text-slate-500 print:hidden">
      <summary className="w-fit cursor-pointer">Cách tính chỉ số</summary>
      <p className="mt-2 leading-5">Hai kỳ so sánh trạng thái hiện tại của việc tạo trong kỳ, trừ việc hủy. Đúng hạn và xong trễ tính trên {a.onTime+a.delayed} việc hoàn thành đủ dữ liệu. Tải tính trên tất cả việc mở ở ngày đo. Việc nhẹ, vừa, nặng tương ứng 1, 2, 4 điểm.</p>
    </details>
  </>;
}

function Groups({groups,select}:{groups:Group[];select:(key:string)=>void}) {
  return <>{['D:','P:'].map(prefix=>{
    const rows=groups.filter(g=>g.scope.key.startsWith(prefix)).sort((a,b)=>prefix==='P:'?b.period.openLate-a.period.openLate:(utilization(b.load)??-1)-(utilization(a.load)??-1));
    if(!rows.length) return null;
    return <section key={prefix} className={box}>
      <h3 className="font-bold">{prefix==='D:'?'So sánh phòng ban':'So sánh dự án'}</h3>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-slate-500"><tr>{(prefix==='D:'?['Phòng ban','Được giao','Hoàn thành','Đúng hạn','Tải nguồn lực','Vượt tải']:['Dự án','Tiến độ','Chưa giao','Chờ duyệt','Quá hạn','Đúng hạn']).map(s=><th className="whitespace-nowrap p-3" key={s}>{s}</th>)}</tr></thead>
        <tbody>{rows.map(g=>{
          const l=utilization(g.load);
          return <tr key={g.scope.key} {...rowAction('Xem '+g.scope.name,()=>select(g.scope.key))} className="cursor-pointer border-t border-slate-100 hover:bg-blue-50">
            <td className="p-3 font-semibold text-blue-700">{g.scope.name}</td>
            {prefix==='P:' ? <>
              <td className="p-3">{percent(rate(g.period.completed,g.period.created))} · {g.period.completed}/{g.period.created}</td>
              <td className="p-3">{g.period.created-g.period.assigned}</td>
              <td className="p-3">{g.period.review}</td>
              <td className="p-3 text-rose-600">{g.period.openLate}</td>
              <td className="p-3">{percent(punctual(g.period))}</td>
            </> : <>
            <td className="p-3">{g.period.assigned}</td><td className="p-3">{g.period.completed}/{g.period.created}</td>
            <td className="p-3">{percent(punctual(g.period))}</td>
            <td className="min-w-32 p-3">{percent(l)}<div className="mt-1 h-1.5 rounded bg-slate-100"><div className={'h-full rounded '+((l??0)>100?'bg-rose-500':'bg-teal-500')} style={{width:Math.min(100,l??0)+'%'}}/></div></td>
            <td className="p-3">{g.load?g.load.overloaded+' / '+g.load.people:'—'}</td></>}
          </tr>;
        })}</tbody>
      </table></div>
    </section>;
  })}</>;
}

export function PerformanceView({area}:{area:Area}) {
  const people=area==='PEOPLE';
  const [scopes,setScopes]=useState<Scope[]>([]);
  const [range,setRange]=useState<Range>(()=>({scope:'',...defaults()}));
  const [mode,setMode]=useState('30');
  const [draft,setDraft]=useState(defaults);
  const [report,setReport]=useState<Report>();
  const [insight,setInsight]=useState<Insight>();
  const [history,setHistory]=useState<HistoryItem[]>([]);
  const [savedId,setSavedId]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [detail,setDetail]=useState<Task|null>(null);
  const {setActiveTab,currentUser}=useAuthStore();

  useEffect(()=>{
    let active=true;
    api.scopes(area).then(items=>{
      if(!active) return;
      setScopes(items);
      if(items.length) setRange(r=>({...r,scope:items[0].key}));
      else { setError(people?'Bạn chưa phụ trách phòng ban nào.':'Bạn chưa quản lý dự án nào.'); setLoading(false); }
    }).catch(e=>{if(active){setError(message(e));setLoading(false);}});
    return ()=>{active=false;};
  },[area]);

  useEffect(()=>{
    if(!range.scope) return;
    let active=true;
    setLoading(true); setError(''); setInsight(undefined); setReport(undefined); setHistory([]);
    const load=async()=>{
      const historyRequest=api.history(range.scope).catch(()=>null);
      const saved=savedId?await api.saved(savedId):null;
      const result=saved?.report ?? await api.report(range);
      if(!active) return;
      setReport(result); setInsight(saved?.insight);
      const list=await historyRequest;
      if(active && list) setHistory(list);
      if(active && !list) setError('Không tải được lịch sử phân tích.');
    };
    load().catch(e=>{if(active)setError(message(e));}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[range,savedId]);

  const select=(scope:string)=>{
    if(busy) return;
    setSavedId(0); setRange({...range,scope});
    setDraft({start:range.start,end:range.end});
  };
  const analyze=async()=>{
    if(busy || !report) return;
    setBusy(true); setError('');
    try {
      const result=await api.analyze(range);
      setInsight(result.insight);
      setReport({...result.report,alerts:report.alerts,staff:report.staff});
      setHistory(items=>[{...range,id:result.id,generated:result.generated,summary:result.insight.summary},...items].slice(0,20));
    } catch(e) {
      const errors:Record<number,string>={
        413:'Chọn một phòng ban hoặc dự án nhỏ hơn.',
        422:'AI chưa trả đủ nội dung. Hãy thử lại hoặc chọn phạm vi nhỏ hơn.',
        429:'AI đang giới hạn lượt gọi. Thử lại sau.',
        502:'Phản hồi AI không hợp lệ. Hãy phân tích lại.',
        503:'Dịch vụ AI chưa sẵn sàng. Kiểm tra khóa API.',
        504:'Kết nối AI quá thời gian. Hãy thử lại.',
        500:'Không thể xử lý hoặc lưu báo cáo.',
      };
      setError(e instanceof ApiError ? errors[e.status ?? 0] ?? e.message : message(e));
    } finally { setBusy(false); }
  };
  const valid=draft.start && draft.end && draft.start<=draft.end && draft.end<=dateKey()
    && Date.parse(draft.end)-Date.parse(draft.start)<366*86400000;
  const dirty=draft.start!==range.start || draft.end!==range.end;
  return <div className="performance-page space-y-4 pb-6 text-sm text-slate-800">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ChartNoAxesCombined className="text-blue-600"/> {people?'Báo cáo nhân sự':'Báo cáo dự án'}</h2>
      <div className="flex flex-wrap gap-2 print:hidden">
        {history.length>0 && <select aria-label="Lịch sử báo cáo" disabled={busy} value={savedId} className={field+' max-w-full'} onChange={e=>{
          const id=Number(e.target.value);
          const previous=history.find(h=>h.id===id);
          if(previous) {
            setMode('custom');
            setDraft({start:previous.start,end:previous.end});
            setRange({...range,start:previous.start,end:previous.end});
          }
          setSavedId(id);
        }}>
          <option value={0}>{savedId?'Về báo cáo hiện tại':'Lịch sử'}</option>
          {history.map(h=><option key={h.id} value={h.id}>{dates(h)} · {short(h.generated)} {h.generated.slice(11,16)}</option>)}
        </select>}
        <button disabled={!report || busy} onClick={()=>window.print()} className={field+' flex items-center gap-2 disabled:opacity-50'}><Printer size={15}/> Lưu PDF</button>
        {!savedId && <button disabled={!report || busy || loading || dirty} onClick={()=>void analyze()}
          title="Gửi tên nhóm và số liệu tổng hợp tới Claude qua DektHe"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          <Sparkles size={16}/>{busy?'Đang phân tích…':insight?'Phân tích lại':'Phân tích AI'}
        </button>}
      </div>
    </div>
    {report && <p className="hidden print:block">{label(report.scope)} · {dates(report.period)}</p>}
    <fieldset disabled={busy || !range.scope} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 text-xs print:hidden">
      <label className="flex min-w-0 items-center gap-3 font-semibold text-slate-600">
        {people?'Phòng ban':'Dự án'}
        <select className={field+' w-full max-w-xs font-normal'} value={range.scope} onChange={e=>select(e.target.value)}>
          {scopes.map(s=><option key={s.key} value={s.key}>{s.name}</option>)}
        </select>
      </label>
      <select aria-label="Kỳ báo cáo" className={field+' sm:ml-auto'} value={mode} onChange={e=>{
        const next=e.target.value;
        setMode(next);
        if(next==='custom') return;
        const dates=preset(next);
        setDraft(dates); setSavedId(0); setRange({...range,...dates});
      }}>
        <option value="7">7 ngày qua</option><option value="30">30 ngày qua</option>
        <option value="month">Tháng này</option><option value="last">Tháng trước</option>
        <option value="custom">Tùy chọn</option>
      </select>
      {mode==='custom' && <>
        <input aria-label="Từ ngày" type="date" min="2000-01-01" max={draft.end} className={field} value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/>
        <span>–</span>
        <input aria-label="Đến ngày" type="date" min={draft.start} max={dateKey()} className={field} value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/>
        <button disabled={!valid || loading} className="rounded-xl bg-blue-600 px-3 py-2 text-white disabled:opacity-50" onClick={()=>{setSavedId(0);setRange({...range,...draft});}}>{savedId?'Xem mới':'Áp dụng'}</button>
        {!valid && <span className="text-red-600">Chọn tối đa 366 ngày, đến hôm nay.</span>}
      </>}
    </fieldset>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-700 print:hidden">{error}</p>}
    {loading && <p role="status">Đang tổng hợp số liệu…</p>}
    {report && <>
      {detail && <TaskDetailDialog detail={detail} onClose={()=>setDetail(null)} onChanged={()=>select(range.scope)}/>}

      {insight && <section className="rounded-2xl border border-indigo-100 bg-indigo-50 p-5">
          <h3 className="flex items-center gap-2 font-bold text-indigo-900"><Sparkles size={17}/> Nhận định AI</h3>
          <p className="mt-4 leading-6">{insight.summary}</p>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">{([['trends','Xu hướng'],['risks','Điểm cần kiểm tra'],['actions','Đề xuất điều chỉnh']] as const).map(([key,title])=>
            <article key={key} className="rounded-xl bg-white p-4 text-xs leading-5"><b>{title}</b>
              {insight[key].length?<ul className="mt-2 list-disc space-y-2 pl-4">{insight[key].map((text,i)=><li key={i}>{text}</li>)}</ul>:<p>Chưa đủ căn cứ.</p>}
            </article>)}</div>
      </section>}
      <Comparison r={report} people={people}/>
      {people && !!report.staff?.length && <StaffTable key={range.scope} staff={report.staff}/>}
      <Groups groups={report.groups} select={select}/>
      {!!report.alerts.length && <section className={box+' print:hidden'}>
        <h3 className="mb-3 font-bold">Việc quá hạn gần nhất · tối đa 10 việc</h3>
        {report.alerts.map(task=><button key={task.id} className="flex w-full items-center justify-between gap-2 border-t py-3 text-left text-xs hover:text-blue-600"
          onClick={()=>{ taskApi.getTaskById(task.id).then(setDetail).catch(e=>setError(message(e))); }}>
          {task.title}<span className="text-rose-600">{short(task.deadline)}</span>
        </button>)}
      </section>}
      {people && currentUser.role!=='HR' && <button className={field+' print:hidden'} onClick={()=>setActiveTab(currentUser.role==='ADMIN'?'members':'manager-team')}>Xem nhân sự và hiệu suất</button>}
    </>}
  </div>;
}
