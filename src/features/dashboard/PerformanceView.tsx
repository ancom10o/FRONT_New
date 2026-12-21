import { MetricDialog, type Selection } from './MetricDialog';
import { ProjectFilter } from './ProjectFilter';
import { projectPeriod } from './projectPeriod';
import { isFinishedProject } from '../tasks/projectStatus';
import { TaskDetailDialog } from '../tasks/TaskDetailDialog';
import { taskApi } from '../../services/api/task.api';
import { Task } from '../../types';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChartNoAxesCombined, Printer, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { ApiError } from '../../services/api/client';
import { performanceApi as api, Area, Staff, Group, HistoryItem, Insight, Load, Period, Range, Report, Scope } from '../../services/api/performance.api';
import { dateKey, dayDifference } from './metrics';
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
  return <OverviewPreview
    onOpen={() => setActiveTab(area === 'PROJECTS' ? 'project-report' : 'people-report')}
    title={<>{area === 'PROJECTS' ? 'Tiến độ dự án' : 'Hiệu suất nhân sự'} · {label(scope)} {last && ' · ' + dates(last)}</>}
    summary={last?.summary || (area === 'PROJECTS' ? 'Xem tiến độ và phân tích rủi ro bằng AI' : 'Xem tiến độ và phân công công việc')}
  />;
}

export function OverviewPreview({ title, summary, onOpen }: {
  title: import('react').ReactNode;
  summary: string;
  onOpen: () => void;
}) {
  return <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-left text-xs text-indigo-900 hover:border-indigo-400">
    <Sparkles className="shrink-0" size={20}/>
    <span className="min-w-0 flex-1"><b>{title}</b>
      <span className="mt-1 block line-clamp-2">{summary}</span>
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

function ProjectWork({report:r,show}:{report:Report;show?:(value:Selection)=>void}) {
  const l=r.load;
  return <section className={box}>
    <h3 className="mb-4 font-bold">Công việc chưa hoàn thành · {short(r.period.end)}</h3>
    {l ? <div className="space-y-4">
      {([['Quá hạn',l.late,'bg-rose-500','late'],['Chưa phân công',l.unassigned,'bg-amber-500','unassigned'],
        ['Chờ duyệt',l.review,'bg-indigo-500','review']] as const).map(([name,n,tone,key])=>
        <button key={name} disabled={!show} className="block w-full rounded text-left enabled:hover:bg-blue-50 enabled:hover:text-blue-700"
          onClick={()=>show?.({key,title:name})}>
          <div className="mb-1 flex justify-between text-xs"><span>{name}</span><b>{n==null?'—':n+' / '+l.open+' việc'}</b></div>
          <div className="h-2 rounded bg-slate-100"><div className={'h-full rounded '+tone} style={{width:(rate(n??0,l.open)??0)+'%'}}/></div>
        </button>)}

    </div> : <p className="text-sm text-slate-500">Chưa có dữ liệu công việc vào cuối kỳ.</p>}
    {r.period.delayed > 0 && <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-slate-600">
      <span>{r.period.delayed} việc tạo trong kỳ đã hoàn thành trễ hạn</span>
      <b className="text-slate-800">Trung bình trễ {(r.period.lateDays/r.period.delayed).toLocaleString('vi-VN',{maximumFractionDigits:1})} ngày</b>
    </div>}
  </section>;
}

function StaffTable({staff}:{staff:Staff[]}) {
  const [expanded,setExpanded]=useState<number>();
  const [filter,setFilter]=useState('all');
  const rows=staff.filter(s=>filter==='all' || (filter==='late' && s.overdue>0)
    || (filter==='over' && s.units>s.capacity) || (filter==='free' && s.units<s.capacity)
    || (filter==='idle' && s.open===0))
    .sort((a,b)=>b.overdue-a.overdue || Number(b.units>b.capacity)-Number(a.units>a.capacity) || b.open-a.open);
  return <section className={box+' min-w-0'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Công việc của từng nhân viên <span className="text-xs text-slate-500">({rows.length})</span></h3>
      <select aria-label="Lọc nhân viên theo công việc" className={field} value={filter} onChange={e=>{setFilter(e.target.value);setExpanded(undefined);}}>
        <option value="all">Tất cả nhân viên</option>
        <option value="late">Có việc quá hạn</option>
        <option value="over">Quá tải</option>
        <option value="free">Có thể nhận thêm</option>
        <option value="idle">Không còn việc đang làm</option>
      </select>
    </div>
    <div key={filter} className="staff-scroll mt-2 overflow-auto overscroll-contain print:overflow-visible">
      <table className="w-full min-w-[850px] table-fixed border-separate border-spacing-0 text-left text-xs print:min-w-0">
        <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600"><tr>
          <th className="w-[21%]">Nhân viên</th>
          <th>Được giao</th><th>Hoàn thành</th><th>Đúng hạn</th>
          <th className="w-[16%]">Chưa hoàn thành</th><th>Quá hạn</th><th className="w-[18%]">Phân công</th>
        </tr></thead>
        {rows.map(s=>{
          const active=expanded===s.id;
          const over=s.units>s.capacity;
          const free=s.units<s.capacity;
          return <tbody key={s.id}>
            <tr {...rowAction('Chi tiết công việc của '+s.name,()=>setExpanded(active?undefined:s.id))}
              aria-expanded={active} className="cursor-pointer hover:bg-blue-50">
              <td title={s.name} className="font-semibold text-blue-700">{s.name}</td>
              <td>{s.assigned}</td><td>{s.completed}</td>
              <td>{percent(rate(s.onTime,s.onTime+s.delayed))}</td>
              <td>{s.open}</td>
              <td className={s.overdue>0?'font-bold text-rose-700':''}>{s.overdue ?? '—'}</td>
              <td><span className={'rounded-full px-2 py-1 text-[11px] font-semibold '+(over?'bg-rose-50 text-rose-700':free?'bg-teal-50 text-teal-700':'bg-amber-50 text-amber-800')}>
                {over?'Quá tải':free?'Có thể nhận thêm':'Đủ việc'}
              </span></td>
            </tr>
            {active && <tr><td colSpan={7} className="bg-blue-50 p-3 leading-5">
              Trong {s.completed} việc đã hoàn thành của kỳ này, {s.onTime} đúng hạn và {s.delayed} trễ hạn.
              {s.completed>s.onTime+s.delayed && ' Có '+(s.completed-s.onTime-s.delayed)+' việc chưa đủ dữ liệu để xét hạn.'}
              {s.capacity>0 && ' Khối lượng việc chưa hoàn thành bằng '+percent(rate(s.units,s.capacity))+' hạn mức phân công.'}
            </td></tr>}
          </tbody>;
        })}
      </table>
      {!rows.length && <p className="p-4 text-center text-slate-500">Không có nhân viên phù hợp.</p>}
    </div>
  </section>;
}

function TeamWork({report:r,show}:{report:Report;show?:(value:Selection)=>void}) {
  const l=r.load;
  const free=r.staff?.filter(s=>s.units<s.capacity).length;
  return <section className={box}>
    <h3 className="flex justify-between font-bold">Tình hình công việc <span className="text-xs font-normal text-slate-500">{short(r.period.end)}</span></h3>
    {l ? <div className="mt-2 divide-y divide-slate-100 text-xs">
      {([
        ['Chưa hoàn thành', l.open+' việc', 'text-slate-800'],
        ['Đã quá hạn', l.late+' việc', l.late?'text-rose-700':''],
        ['Chờ duyệt', l.review+' việc', l.review?'text-indigo-700':''],
        ['Đang quá tải', l.overloaded+' người', l.overloaded?'text-amber-700':''],
        ...(r.staff?.length ? [['Có thể nhận thêm việc', free+' người','text-teal-700']] : []),
      ]).map(([name,value,tone],i)=><button key={name} disabled={!show}
        onClick={()=>show?.({key:['open','late','review','over','free'][i],title:name})}
        className="flex w-full items-center justify-between py-2.5 enabled:hover:bg-blue-50 enabled:hover:text-blue-700">
        <span>{name}</span><b className={tone}>{value}</b>
      </button>)}
    </div> : <p className="mt-4 text-xs text-slate-500">Chưa có dữ liệu cuối kỳ.</p>}
  </section>;
}

function Comparison({r,people,openTask}:{r:Report;people:boolean;openTask:(id:number)=>void}) {
  const [selection,setSelection]=useState<Selection>();
  const canInspect=Array.isArray(r.breakdown);
  const live=canInspect && r.period.end===r.measured?.slice(0,10);
  const finished=!people && isFinishedProject(r.scope.status ?? undefined) && r.period.everLate!=null;
  const keys=people ? ['people','period.created','period.punctual','late']
    : ['period.created','period.review','period.unassigned',finished?'period.everLate':'late'];
  const a=r.period, b=r.previous;
  const l=r.load;
  const stats=people ? [
    ['Nhân viên đang làm việc',l?.people ?? '—','text-blue-700'],
    ['Hoàn thành / Việc tạo trong kỳ',a.completed+' / '+a.created,'text-indigo-700'],
    ['Hoàn thành đúng hạn',percent(punctual(a)),'text-teal-700'],
    ['Việc đang quá hạn',l?.late ?? '—','text-rose-600'],
  ] : [
    ['Tiến độ trong kỳ',percent(rate(a.completed,a.created)),'text-blue-700'],
    ['Chờ duyệt',a.review,'text-indigo-700'],
    ['Chưa giao',a.created-a.assigned,'text-amber-700'],
    finished ? ['Từng quá hạn',a.everLate ?? '—','text-rose-600'] : ['Đang quá hạn',l?.late ?? '—','text-rose-600'],
  ];

  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([name,value,tone],i)=>
      <button key={name} disabled={!canInspect || (!live && !keys[i].startsWith('period.'))}
        onClick={()=>setSelection({key:keys[i],title:String(name)})}
        className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left enabled:hover:border-blue-400 enabled:hover:bg-blue-50">
        <p className="text-xs font-medium text-slate-500">{name}</p>
        <b className={'mt-1 block text-2xl '+tone}>{value}</b>
      </button>)}</div>
    <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
      <section className={box}>
        <h3 className="font-bold">{people?'So sánh công việc theo ngày tạo':'Tiến độ theo kỳ tạo'}</h3>
        <div className="my-4 flex flex-wrap gap-4 text-xs text-slate-600">
          {[a,b].map((p,i)=><span key={i} className="flex items-center gap-2"><i className={'h-2.5 w-2.5 rounded-sm '+(i?'bg-slate-300':'bg-blue-600')}/>{i?'Kỳ trước':'Kỳ chọn'} · {dates(p)}</span>)}
        </div>
        <div className="space-y-2">
          {([['created','Tổng việc'],['completed','Hoàn thành'],['onTime','Đúng hạn'],['delayed','Xong trễ'],['everLate','Từng quá hạn'],['openLate','Đang quá hạn'],['review','Chờ duyệt']] as const).filter(([key])=>key!=='everLate' || a.everLate!=null).map(([key,title])=>
            <div key={key} className="flex items-center gap-2 text-xs">
              <button disabled={!canInspect} className="w-24 text-left enabled:hover:text-blue-700"
                onClick={()=>setSelection({key:'period.'+key,title})}>{title}</button>
              <div className="flex-1">{[a,b].map((v,i)=><button key={i}
                disabled={!canInspect} aria-label={title+' '+dates(v)+' · '+(v[key]??'—')}
                onClick={()=>setSelection({key:(i?'previous.':'period.')+key,title})}
                className="flex w-full items-center gap-2 rounded enabled:hover:bg-blue-50 enabled:hover:text-blue-700">
                <div className="flex-1 rounded bg-slate-50"><div style={{width:(100*(v[key]??0)/Math.max(1,a.created,b.created))+'%'}} className={'h-2 rounded '+(i?'bg-slate-300':'bg-blue-600')}/></div>
                <b className="w-8 text-right">{v[key]??'—'}</b>
              </button>)}</div>
            </div>)}
        </div>
        {finished && <p className="mt-3 text-sm text-slate-700">
          Đúng hạn <b>{percent(punctual(a))}</b> trong số việc đủ dữ liệu.
          {a.delayed>0 && <> Trung bình mỗi việc xong trễ chậm <b>{(a.lateDays/a.delayed).toLocaleString('vi-VN',{maximumFractionDigits:2})} ngày</b>.</>}
        </p>}
        {a.everLate!=null && <p className="mt-2 text-xs text-slate-500">“Từng quá hạn” gồm cả việc xong trễ, đang quá hạn và việc được gia hạn sau khi đã quá hạn. Mỗi việc chỉ tính một lần.</p>}
        {!!a.demoCompletions && <p className="mt-2 text-xs text-slate-500">Có {a.demoCompletions} mốc hoàn thành mô phỏng trong kỳ chọn.</p>}
        {!!a.unknown && <p className="mt-2 text-xs text-amber-700">{a.unknown} việc thiếu mốc tính đúng hạn</p>}
      </section>
      {people ? <TeamWork report={r} show={live?setSelection:undefined}/> : <ProjectWork report={r} show={live?setSelection:undefined}/>}
    </div>
    {selection && <MetricDialog report={r} selection={selection} close={()=>setSelection(undefined)} openTask={openTask}/>}
  </>;
}

function Groups({groups,select}:{groups:Group[];select:(key:string)=>void}) {
  return <>{['D:','P:'].map(prefix=>{
    const rows=groups.filter(g=>g.scope.key.startsWith(prefix)).sort((a,b)=>prefix==='P:'?b.period.openLate-a.period.openLate:(utilization(b.load)??-1)-(utilization(a.load)??-1));
    if(!rows.length) return null;
    return <section key={prefix} className={box}>
      <h3 className="font-bold">{prefix==='D:'?'So sánh phòng ban':'So sánh dự án'}</h3>
      <div className="mt-3 max-h-64 overflow-auto print:max-h-none print:overflow-visible"><table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-slate-50 text-slate-500"><tr>{(prefix==='D:'?['Phòng ban','Được giao','Hoàn thành','Đúng hạn','Việc quá hạn','Người quá tải']:['Dự án','Tiến độ','Chưa giao','Chờ duyệt','Quá hạn','Đúng hạn']).map(s=><th className="whitespace-nowrap p-3" key={s}>{s}</th>)}</tr></thead>
        <tbody>{rows.map(g=>{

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
            <td className="p-3">{g.load?.late ?? '—'}</td>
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
  const regularPeriod=useRef<{mode:string; dates:Omit<Range,'scope'>}>({mode:'30',dates:draft});
  const [report,setReport]=useState<Report>();
  const [insight,setInsight]=useState<Insight>();
  const [history,setHistory]=useState<HistoryItem[]>([]);
  const [savedId,setSavedId]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [detail,setDetail]=useState<Task|null>(null);
  const {setActiveTab,currentUser}=useAuthStore();
  const managerReport=people && currentUser.role==='MANAGER';
  const departmentKey='D:'+(currentUser.departmentId || currentUser.department_id);
  const department=people && range.scope.startsWith('D:') ? scopes.find(s=>s.key===range.scope) : undefined;

  useEffect(()=>{
    let active=true;
    api.scopes(area).then(items=>{
      if(!active) return;
      if(managerReport) {
        const own=items.find(s=>s.key===departmentKey);
        items=own ? [own] : items.slice(0,1);
      }
      setScopes(items);
      if(items.length) {
        const full=projectPeriod(items[0]);
        const dates=full ?? defaults();
        setSavedId(0);
        setMode(full?'project':'30');
        setDraft(dates);
        setRange({scope:items[0].key,...dates});
      }
      else { setError(people?'Bạn chưa phụ trách phòng ban nào.':'Bạn chưa quản lý dự án nào.'); setLoading(false); }
    }).catch(e=>{if(active){setError(message(e));setLoading(false);}});
    return ()=>{active=false;};
  },[area,managerReport,departmentKey]);

  useEffect(()=>{
    if(!range.scope) return;
    let active=true;
    setLoading(true); setError(''); setInsight(undefined); setReport(undefined); setHistory([]);
    const load=async()=>{
      const historyRequest=api.history(range.scope).catch(()=>null);
      const saved=savedId?await api.saved(savedId):null;
      const result=saved?.report ?? await api.report(range);
      if(!active) return;
      setReport(saved ? {...result,breakdown:undefined} : result); setInsight(saved?.insight);
      const list=await historyRequest;
      if(active && list) setHistory(list);
      if(active && !list) setError('Không tải được lịch sử phân tích.');
    };
    load().catch(e=>{if(active)setError(message(e));}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[range,savedId]);

  const selectedProject = !people && range.scope.startsWith('P:')
    ? scopes.find(scope => scope.key === range.scope) : undefined;
  const fullPeriod=projectPeriod(selectedProject);
  const applyPeriod=(scope:string, nextMode:string, dates:Omit<Range,'scope'>)=>{
    setSavedId(0);
    setMode(nextMode);
    setDraft({start:dates.start,end:dates.end});
    setRange({scope,...dates});
  };
  const select=(scope:string)=>{
    if(busy) return;
    const full=projectPeriod(scopes.find(item=>item.key===scope));
    if(!fullPeriod && !savedId) {
      const {start,end,calendarMonth}=range;
      regularPeriod.current={mode,dates:{start,end,calendarMonth}};
    }
    if(full) applyPeriod(scope,'project',full);
    else applyPeriod(scope,regularPeriod.current.mode,regularPeriod.current.dates);
  };
  const analyze=async()=>{
    if(busy || !report) return;
    setBusy(true); setError('');
    try {
      const result=await api.analyze(range);
      setInsight(result.insight);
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
  const dirty=draft.start!==range.start || draft.end!==range.end || (mode==='custom' && !!range.calendarMonth);
  return <div className={'performance-page text-sm text-slate-800 ' + (people ? 'people-performance space-y-3' : 'project-performance space-y-3')}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><ChartNoAxesCombined className="text-blue-600"/> <span>{people?'Báo cáo nhân sự':'Báo cáo dự án'}{department && ' – '+department.name}</span></h2>
      <div className="flex flex-wrap gap-2 print:hidden">
        {history.length>0 && <select aria-label="Lịch sử báo cáo" disabled={busy} value={savedId} className={field+' max-w-full'} onChange={e=>{
          const id=Number(e.target.value);
          const previous=history.find(h=>h.id===id);
          if(previous) {
            setMode('custom');
            setDraft({start:previous.start,end:previous.end});
            setRange({scope:range.scope,start:previous.start,end:previous.end});
          } else if(fullPeriod) {
            applyPeriod(range.scope,'project',fullPeriod);
          }
          setSavedId(id);
        }}>
          <option value={0}>{savedId?'Về báo cáo hiện tại':'Lịch sử'}</option>
          {history.map(h=><option key={h.id} value={h.id}>{dates(h)} · {short(h.generated)} {h.generated.slice(11,16)}</option>)}
        </select>}
      {people && currentUser.role!=='HR' && <button className={field+' print:hidden'} onClick={()=>setActiveTab(currentUser.role==='ADMIN'?'members':'manager-team')}>Xem nhân sự</button>}
        <button disabled={!report || busy} onClick={()=>window.print()} className={field+' flex items-center gap-2 disabled:opacity-50'}><Printer size={15}/> Lưu PDF</button>
        {!savedId && <button disabled={!report || busy || loading || dirty} onClick={()=>void analyze()}
          title="Gửi tên nhóm và số liệu tổng hợp tới Claude qua DektHe"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          <Sparkles size={16}/>{busy?'Đang phân tích…':insight?'Phân tích lại':'Phân tích AI'}
        </button>}
      </div>
    </div>
    {report && <p className="hidden print:block">{label(report.scope)} · {dates(report.period)}</p>}
    <fieldset disabled={busy || !range.scope} className={'flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border bg-white p-3 text-xs print:hidden' +
      (selectedProject && mode !== 'custom' ? ' xl:grid xl:grid-cols-[1fr_1.2fr_1fr]' : '')}>
      {managerReport ? <span className="font-semibold text-slate-600">Kỳ báo cáo</span> : people && currentUser.role==='ADMIN' ?
        <ProjectFilter departments scopes={scopes} value={range.scope} select={select}/> : people ? <label className="flex w-full min-w-0 items-center gap-3 font-semibold text-slate-600 sm:max-w-md">
        <span className="shrink-0 whitespace-nowrap">Phòng ban</span>
        <select className={field+' flex-1 font-normal'} value={range.scope} onChange={e=>select(e.target.value)}>
          {scopes.map(s=><option key={s.key} value={s.key}>{s.name}</option>)}
        </select>
      </label> : <ProjectFilter scopes={scopes} value={range.scope} select={select} />}
      {selectedProject && (
        <div aria-live="polite" className={'order-last w-full min-w-0 text-center ' +
          (mode !== 'custom' ? 'xl:order-none' : '2xl:order-none 2xl:w-auto 2xl:flex-1')}>
          <strong className="block truncate text-base font-extrabold leading-5 text-slate-900" title={selectedProject.name}>
            {selectedProject.name}
          </strong>
          <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] tabular-nums text-slate-500">
            <span>Bắt đầu <b className="font-semibold text-blue-700">{selectedProject.startDate ? short(selectedProject.startDate) : 'Chưa cập nhật'}</b></span>
            <span>{fullPeriod?'Hoàn thành':'Kết thúc'} <b className="font-semibold text-blue-700">{selectedProject.endDate ? short(selectedProject.endDate) : 'Chưa cập nhật'}</b></span>
          </div>
        </div>
      )}
      <select aria-label="Kỳ báo cáo" className={field+' sm:ml-auto'} value={mode} onChange={e=>{
        const next=e.target.value;
        if(next==='custom') { setMode(next); return; }
        if(next==='project' && fullPeriod) return applyPeriod(range.scope,next,fullPeriod);
        applyPeriod(range.scope,next,{...preset(next),calendarMonth:next==='month'||next==='last'});
      }}>
        {fullPeriod ? <option value="project">Toàn bộ dự án</option> : <>
          <option value="7">7 ngày qua</option><option value="30">30 ngày qua</option>
          <option value="month">Tháng này</option><option value="last">Tháng trước</option>
        </>}
        <option value="custom">Tùy chọn</option>
      </select>
      {mode==='custom' && <>
        <input aria-label="Từ ngày" type="date" min="2000-01-01" max={draft.end} className={field} value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/>
        <span>–</span>
        <input aria-label="Đến ngày" type="date" min={draft.start} max={dateKey()} className={field} value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/>
        <button disabled={!valid || loading} className="rounded-xl bg-blue-600 px-3 py-2 text-white disabled:opacity-50" onClick={()=>{setSavedId(0);setRange({scope:range.scope,...draft});}}>{savedId?'Xem mới':'Áp dụng'}</button>
        {!valid && <span className="text-red-600">Chọn tối đa 366 ngày, đến hôm nay.</span>}
      </>}
    </fieldset>
    {selectedProject && isFinishedProject(selectedProject.status ?? undefined) && !fullPeriod &&
      <p className="text-xs text-amber-800">Dự án thiếu mốc thời gian hợp lệ. Chọn kỳ tùy chỉnh để xem báo cáo.</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-700 print:hidden">{error}</p>}
    {loading && <p role="status">Đang tổng hợp số liệu…</p>}
    {report && <>
      {detail && <TaskDetailDialog detail={detail} onClose={()=>setDetail(null)} onChanged={()=>setRange({...range})}/>}
      {report.scope.totals && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
        <strong className="text-sm">Toàn dự án đã hoàn thành {report.scope.totals.completed}/{report.scope.totals.total} công việc</strong>
        {report.scope.totals.beforeStart>0 && <span>{report.scope.totals.beforeStart} việc được tạo trước ngày bắt đầu. Các chỉ số trong kỳ tính trên {report.period.created} việc tạo từ {short(report.period.start)} đến {short(report.period.end)}.</span>}
      </div>}

      {insight && <section className="rounded-2xl border border-indigo-100 bg-indigo-50 p-5">
          <h3 className="flex items-center gap-2 font-bold text-indigo-900"><Sparkles size={17}/> Nhận định AI</h3>
          <p className="mt-4 leading-6">{insight.summary}</p>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">{([['trends','Xu hướng'],['risks','Điểm cần kiểm tra'],['actions','Đề xuất điều chỉnh']] as const).map(([key,title])=>
            <article key={key} className="rounded-xl bg-white p-4 text-xs leading-5"><b>{title}</b>
              {insight[key].length?<ul className="mt-2 list-disc space-y-2 pl-4">{insight[key].map((text,i)=><li key={i}>{text}</li>)}</ul>:<p>Chưa đủ căn cứ.</p>}
            </article>)}</div>
      </section>}
      <Comparison r={report} people={people} openTask={id=>{
        taskApi.getTaskById(id).then(setDetail).catch(e=>setError(message(e)));
      }}/>
      {people && !!report.staff?.length && <StaffTable key={range.scope} staff={report.staff}/>}
      <Groups groups={report.groups} select={select}/>
      {!people && !savedId && report.period.end === dateKey() && <section className={box+' overdue-panel min-w-0 print:hidden'}>
        <h3 className="mb-3 flex items-center gap-2 font-bold">Công việc đang quá hạn
          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs text-rose-700">{report.alerts.length}</span>
        </h3>
        {report.alerts.length === 0 ? <p className="text-xs text-slate-500">Không có công việc quá hạn.</p> :
          <div key={report.scope.key} className="overdue-scroll overflow-auto overscroll-contain rounded-xl ring-1 ring-slate-100">
            <table className="w-full min-w-[800px] table-fixed border-separate border-spacing-0 text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600">
                <tr>
                  <th>Công việc</th>
                  {report.scope.key === 'PROJECTS' && <th className="w-[18%]">Dự án</th>}
                  <th className="w-[18%]">Người phụ trách</th>
                  <th className="w-32">Trạng thái</th>
                  <th className="w-36">Hạn hoàn thành</th>
                  <th className="w-32 text-right" aria-sort="descending">Thời gian trễ ↓</th>
                </tr>
              </thead>
              <tbody>
                {report.alerts.map(task => <tr key={task.id} className="cursor-pointer hover:bg-blue-50 focus-visible:outline-blue-500"
                  {...rowAction('Xem '+task.title, () => {
                    taskApi.getTaskById(task.id).then(setDetail).catch(e=>setError(message(e)));
                  })}>
                  <td title={task.title} className="font-semibold text-blue-700">{task.title}</td>
                  {report.scope.key === 'PROJECTS' && <td title={task.projectName}>{task.projectName}</td>}
                  <td title={task.assigneeName || 'Chưa phân công'}>{task.assigneeName || 'Chưa phân công'}</td>
                  <td>{task.status === 'REVIEW' ? 'Chờ duyệt' : task.status === 'IN_PROGRESS' ? 'Đang làm' : 'Chưa bắt đầu'}</td>
                  <td className="tabular-nums">{short(task.deadline)}</td>
                  <td className="text-right"><span className="rounded-full bg-rose-50 px-2 py-1 font-semibold text-rose-700">
                    {-dayDifference(task.deadline,report.period.end)} ngày
                  </span></td>
                </tr>)}
              </tbody>
            </table>
          </div>}
      </section>}

    </>}
  </div>;
}
