import { rowAction } from '../../components/common/rowAction';
import { displayLabel } from '../../components/common/displayLabel';
import React from 'react';
import { useGetHRViolations } from '../../hooks/useHR';
import { SkeletonTable } from '../../components/common/SkeletonTable';

export const HRTaskList: React.FC = () => {
  const { violations, isLoading, error, refetch } = useGetHRViolations();

  const [expanded, setExpanded] = React.useState<string | null>(null);
  if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}<button onClick={() => void refetch()} className="ml-3 text-blue-700">Thử lại</button></div>;
  if (!isLoading && !violations.length) return <div role="status" className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Chưa có dữ liệu phù hợp để hiển thị.</div>;
  return (
    <div className="bg-white/90 backdrop-blur-md border border-slate-100 rounded-3xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Danh sách công việc vi phạm hạn hoàn thành</h2>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-rose-50 text-rose-600 rounded-xl">
          {violations.length} công việc vi phạm
        </span>
      </div>

      {isLoading ? (
        <SkeletonTable rows={4} cols={7} />
      ) : (
        <div className="bounded-list-region">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-medium">
                <th className="pb-3 font-semibold">Công việc</th>
                <th className="pb-3 font-semibold">Nhân sự</th>
                <th className="pb-3 font-semibold">Bộ phận</th>
                <th className="pb-3 font-semibold">Dự án</th>
                <th className="pb-3 font-semibold">Hạn chót</th>
                <th className="pb-3 font-semibold">Hoàn thành</th>
                <th className="pb-3 font-semibold text-center">Trễ (ngày)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {violations.map((t) => (
                <React.Fragment key={t.id}>
                <tr {...rowAction(`Chi tiết ${t.title}`, () => setExpanded(old => old === String(t.id) ? null : String(t.id)))}
                    aria-expanded={expanded === String(t.id)} className="cursor-pointer hover:bg-slate-50/70 transition focus-visible:outline-blue-500">
                  <td className="py-3.5 pr-3">
                    <div className="font-bold text-slate-800">{t.title}</div>
                    <div className="text-[11px] text-slate-400">{t.description}</div>
                  </td>
                  <td className="py-3.5 pr-3 font-medium text-slate-700">{t.assigneeName}</td>
                  <td className="py-3.5 pr-3 text-slate-500">{t.departmentName}</td>
                  <td className="py-3.5 pr-3 text-slate-600">{t.projectName}</td>
                  <td className="py-3.5 pr-3 text-slate-500 whitespace-nowrap">{t.dueDate}</td>
                  <td className="py-3.5 pr-3 text-slate-500 whitespace-nowrap">{t.completedDate || '-'}</td>
                  <td className="py-3.5 text-center">
                    {(t.overdueDays ?? 0) > 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-600">
                        Trễ {t.overdueDays} ngày
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                        Đúng hạn
                      </span>
                    )}
                  </td>
                </tr>
                {expanded === String(t.id) && <tr>
                  <td colSpan={7} className="bg-slate-50 p-4 text-xs text-slate-700">
                      <b>{t.title}</b> · {displayLabel(t.status)} · {displayLabel(t.priority)}
                      <p className="mt-1 whitespace-pre-wrap">{t.description || 'Chưa có mô tả'}</p>
                      <p className="mt-1">Bắt đầu {t.startDate?.slice(0,10) || '—'} · Hạn {t.dueDate?.slice(0,10) || '—'} · Hoàn thành {t.completedDate?.slice(0,10) || '—'}</p>
                  </td>
                </tr>}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
