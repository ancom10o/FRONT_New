import { build } from 'esbuild';
import assert from 'node:assert/strict';
import test from 'node:test';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/features/dashboard/metrics';
      export { projectPeriod } from './src/features/dashboard/projectPeriod';
      export { apiClient } from './src/services/api/client';
      export { dashboardApi } from './src/services/api/dashboard.api';
      export { projectApi } from './src/services/api/project.api';
      export { taskApi } from './src/services/api/task.api';
    `,
  },
  write: false, bundle: true, platform: 'browser', format: 'esm',
  define: { 'import.meta.env.VITE_API_BASE_URL': '"/api"' },
});
globalThis.sessionStorage = { getItem: () => null };
const { apiClient, dashboardApi, projectApi, taskApi, dayDifference, dateKey, completionPercent, workloadUnits, isOpenTask, nearestDeadlineFirst, projectPeriod } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('Báo cáo toàn dự án dùng đúng mốc bắt đầu và hoàn thành, kể cả khi qua năm', () => {
  const scope = {key:'P:4', status:'COMPLETED', startDate:'2025-10-06', endDate:'2026-02-20'};
  const period = changes => projectPeriod({...scope, ...changes}, '2026-12-21');
  assert.deepEqual(period({}), {start:'2025-10-06',end:'2026-02-20'});
  assert.deepEqual(period({startDate:scope.endDate}), {start:scope.endDate,end:scope.endDate});
  assert.equal(period({startDate:'2024-01-01'}).start, '2024-01-01');
  for (const change of [{status:'ACTIVE'}, {status:'PLANNING'}, {key:'D:4'}, {key:'PROJECTS'},
    {startDate:null}, {endDate:null}, {startDate:'2026-03-01'}, {endDate:'2027-01-01'}]) {
    assert.equal(period(change), undefined);
  }
});

test('Ngày Việt Nam, cuối năm và mốc cảnh báo 7 ngày', () => {
  assert.equal(dateKey(new Date('2026-12-13T17:01:00Z')), '2026-12-14');
  for (const day of [12,13,14,15,21,22]) {
    assert.equal(dayDifference('2026-12-'+day+'T23:59:59', '2026-12-14'), day-14);
  }
  assert.equal(dayDifference('2027-01-01', '2026-12-31'), 1);
  assert.ok(Number.isNaN(dayDifference('')));
});

test('Tiến độ khi hủy, không có việc và làm tròn', () => {
  assert.equal(completionPercent(8,10,2),100);
  assert.equal(completionPercent(0,2,2),0);
  assert.equal(completionPercent(0,0,0),0);
  assert.equal(completionPercent(1,3,0),33);
});

test('Tải thiếu mặc định 1, bỏ việc đã hủy và hoàn thành', () => {
  const tasks = ['HIGH','MEDIUM','LOW',null].map(workload => ({status:'TODO',workload}));
  tasks.push({status:'CANCELLED',workload:'HIGH'}, {status:'DONE',workload:'MEDIUM'});
  assert.equal(workloadUnits(tasks),8);
  assert.equal(tasks.filter(isOpenTask).length,4);
});

test('Adapter API phân trang và trạng thái thật của công việc', async () => {
  apiClient.defaults.adapter = async config => {
    assert.ok(['/projects','/tasks/my-tasks'].includes(config.url));
    const page = config.params.page;
    const row = {id: page+1, projectId: 5, title: 'A', deadline:'2020-01-10', overdueDays:100,
      status: page ? 'CANCELLED' : 'COMPLETED'};
    return {config, status:200, data:{success:true,data:{totalPages:2,content:[row]}}};
  };
  assert.deepEqual((await projectApi.getProjects()).map(p=>p.id), [1,2]);
  assert.deepEqual((await taskApi.getMyTasks()).map(t=>[t.status,t.overdueDays]), [['DONE',0],['CANCELLED',0]]);
});

test('Đường dẫn API tổng hợp và ánh xạ trưởng phòng', async () => {
  const urls = [];
  apiClient.defaults.adapter = async config => {
    urls.push(config.url);
    return {config, status:200, data:{success:true,data:{totalTasks:10,users:[],departments:[{id:1,managerId:8}]}}};
  };
  assert.equal((await dashboardApi.getOverview()).totalTasks,10);
  assert.equal((await dashboardApi.getHrOverview()).departments[0].manager_id,8);
  assert.deepEqual(urls,['/dashboard/overview','/dashboard/hr-overview']);
});

test('Ưu tiên hạn gần nhất, quá hạn trước khi bằng ngày, không đổi mảng gốc', () => {
  const rows = [null, 14, 15, 10, 13, 14].map((day, id) => ({
    id, deadline: day ? '2026-12-' + day : '', status: id === 1 ? 'DONE' : 'TODO',
  }));
  assert.deepEqual(nearestDeadlineFirst(rows, '2026-12-14').map(t => t.id), [5,4,2,3,1,0]);
  assert.equal(rows[0].id, 0);
});
