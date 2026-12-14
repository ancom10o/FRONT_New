import { rowAction } from '../../components/common/rowAction';
import { displayLabel } from '../../components/common/displayLabel';
import React from 'react';
import { useGetHRScorecards } from '../../hooks/useHR';
import { SkeletonTable } from '../../components/common/SkeletonTable';

export const HRScorecard: React.FC = () => {
  const { scorecards, isLoading, error, refetch } = useGetHRScorecards();

  const [expanded, setExpanded] = React.useState<string | null>(null);
  if (error) return <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}<button onClick={() => void refetch()} className="ml-3 text-blue-700">Thử lại</button></div>;
  if (!isLoading && !scorecards.length) return <div role="status" className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Chưa có dữ liệu phù hợp để hiển thị.</div>;
  return (
    <div className="bg-white/90 backdrop-blur-md border border-slate-100 rounded-3xl p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Bảng điểm nhân sự</h2>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-blue-50 text-blue-600 rounded-xl">
          {scorecards.length} nhân sự
        </span>
      </div>

      {isLoading ? (
        <SkeletonTable rows={5} cols={9} />
      ) : (
        <div className="bounded-list-region">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-medium">
                <th className="pb-3 font-semibold">Nhân sự</th>
                <th className="pb-3 font-semibold">Bộ phận</th>
                <th className="pb-3 font-semibold">Vai trò</th>
                <th className="pb-3 font-semibold text-center">Tổng việc</th>
                <th className="pb-3 font-semibold text-center">Hoàn thành</th>
                <th className="pb-3 font-semibold text-center">Đúng hạn</th>
                <th className="pb-3 font-semibold text-center">Trễ hạn hoàn thành</th>
                <th className="pb-3 font-semibold text-center">Trễ TB (ngày)</th>
                <th className="pb-3 font-semibold text-center">Trọng số TB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {scorecards.map((item) => (
                <React.Fragment key={item.userId}>
                <tr {...rowAction(`Chi tiết ${item.userName}`, () => setExpanded(old => old === String(item.userId) ? null : String(item.userId)))}
                    aria-expanded={expanded === String(item.userId)} className="cursor-pointer hover:bg-slate-50/70 transition focus-visible:outline-blue-500">
                  <td className="py-3.5 pr-3">
                    <div className="font-bold text-slate-800">{item.userName}</div>
                    <div className="text-[11px] text-slate-400">{item.userEmail}</div>
                  </td>
                  <td className="py-3.5 pr-3 text-slate-600 font-medium">{item.departmentName}</td>
                  <td className="py-3.5 pr-3 text-slate-500">{displayLabel(item.roleName)}</td>
                  <td className="py-3.5 text-center font-semibold text-slate-700">{item.totalTasks}</td>
                  <td className="py-3.5 text-center font-semibold text-slate-700">{item.completedTasks}</td>
                  <td className="py-3.5 text-center font-semibold text-emerald-600">
                    {item.onTimeTasks} ({item.onTimeRate}%)
                  </td>
                  <td className="py-3.5 text-center font-semibold text-rose-500">{item.overdueTasks}</td>
                  <td className="py-3.5 text-center text-slate-600">{item.avgOverdueDays}</td>
                  <td className="py-3.5 text-center text-slate-600">{item.avgWeightScore}</td>
                </tr>
                {expanded === String(item.userId) && <tr>
                  <td colSpan={9} className="bg-slate-50 p-4 text-xs text-slate-700">
                      <b>{item.userName}</b> · Điểm tổng hợp {item.overallScore ?? '—'} · Xếp loại {item.rankTier || '—'}
                      <p className="mt-1">Đã hoàn thành {item.completedTasks}/{item.totalTasks} công việc, trong đó {item.onTimeTasks} việc đúng hạn.</p>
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
