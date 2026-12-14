import { X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import type { Report } from '../../services/api/performance.api';

export type Selection = {key:string; title:string};
const short = (value?:string|null) => value ? value.slice(0,10).split('-').reverse().join('/') : '—';

export function MetricDialog({report,selection,close,openTask}:{
  report:Report; selection:Selection; close:()=>void; openTask:(id:number)=>void;
}) {
  const ref=useDialog(true,close);
  const {key,title}=selection;
  const staffView=['people','over','free'].includes(key);
  const staff=(report.staff??[]).filter(s=>key==='people'||(key==='over'?s.units>s.capacity:s.units<s.capacity));
  const period=key.startsWith('previous.')?report.previous:key.startsWith('period.')?report.period:null;
  const rows=(report.breakdown??[]).filter(t=>key==='period.punctual'
    ? t.metrics.includes('period.onTime') || t.metrics.includes('period.delayed')
    : t.metrics.includes(key)).sort((a,b)=>(a.deadline??'9999').localeCompare(b.deadline??'9999'));
  const visible=rows.filter(t=>t.id!=null);
  const restricted=new Map<string,number>();
  for(const row of rows) if(row.id==null) {
    const name=row.assignee || 'Chưa phân công';
    restricted.set(name,(restricted.get(name)??0)+1);
  }
  const count=staffView?staff.length:rows.length;
  const a=report.period;

  return <div className="fixed inset-0 z-50 !m-0 grid place-items-center bg-slate-950/40 p-4 print:hidden"
    onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div role="dialog" aria-modal="true" aria-labelledby="metric-title" ref={ref}
      className="flex max-h-[82dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
      <div className="flex items-start justify-between gap-3 border-b p-5">
        <div>
          <h3 id="metric-title" className="text-base font-bold">{title} · {count} {staffView?'người':'việc'}</h3>
          <p className="mt-1 text-xs text-slate-500">{report.scope.name} · {period?
            'Tạo từ '+short(period.start)+' đến '+short(period.end):'Ngày '+short(a.end)}</p>
          {key==='period.punctual' && <p className="mt-2 text-xs">
            {a.onTime} đúng hạn · {a.delayed} trễ hạn · {a.unknown} thiếu dữ liệu
            {count>0 && <b className="ml-2 text-teal-700">{a.onTime}/{count} = {Math.round(a.onTime/count*100)}%</b>}
          </p>}
          {key==='period.created' && <p className="mt-2 text-xs">Đã hoàn thành {a.completed}/{a.created} việc</p>}
        </div>
        <button aria-label="Đóng chi tiết" onClick={close} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button>
      </div>
      <div className="min-h-0 overflow-auto overscroll-contain px-5 pb-4">
        {!count && <p className="py-8 text-center text-slate-500">Không có dữ liệu phù hợp.</p>}
        {staffView && staff.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-3 text-xs">
          <b>{s.name}</b><span>{s.open} chưa hoàn thành · {s.overdue} quá hạn</span>
          <span className="font-semibold">{s.units>s.capacity?'Quá tải':s.units<s.capacity?'Có thể nhận thêm':'Đủ việc'}</span>
        </div>)}
        {!staffView && visible.map(t=>{
          const state=t.metrics.some(k=>k.endsWith('.onTime'))?'Đúng hạn':t.metrics.some(k=>k.endsWith('.delayed'))?'Xong trễ':
            t.status==='COMPLETED'?'Hoàn thành':t.status==='REVIEW'?'Chờ duyệt':t.status==='IN_PROGRESS'?'Đang làm':'Chưa bắt đầu';
          return <button key={t.id} type="button" onClick={()=>{close();openTask(t.id!);}}
            className="flex w-full flex-wrap items-center justify-between gap-3 border-b px-1 py-3 text-left text-xs hover:bg-blue-50">
            <span className="min-w-0 flex-1 basis-56 break-words">
              <b className="text-sm text-blue-700">{t.title}</b>
              <span className="mt-1 block text-slate-600">{t.assignee || 'Chưa phân công'} · {t.project}</span>
            </span>
            <span className="space-y-1 sm:text-right">
              <b className="block">{state}</b>
              <span className="block text-slate-600">Hạn {short(t.deadline)}{t.completed && ' · Xong '+short(t.completed)}</span>
            </span>
          </button>;
        })}
        {!staffView && restricted.size>0 && <>
          <p className="mt-4 text-xs text-slate-500">Việc ngoài quyền xem chi tiết dự án</p>
          {[...restricted].map(([name,n])=><div key={name} className="flex justify-between border-b py-3 text-xs"><b>{name}</b>{n} việc</div>)}
        </>}
      </div>
    </div>
  </div>;
}

