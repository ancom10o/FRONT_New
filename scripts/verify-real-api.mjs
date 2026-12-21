import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const directory = await mkdtemp(join(tmpdir(), 'frontend-api-check-'));
let passed = 0;
try {
  const output = join(directory, 'api.mjs');
  await build({
    stdin: {
      contents: `
        export { apiClient, ApiError } from './src/services/api/client';
        export { emailApi } from './src/services/api/email.api';
        export { hrApi } from './src/services/api/hr.api';
        export { dashboardApi } from './src/services/api/dashboard.api';
        export { taskSchema } from './src/schema/task.schema';
        export { formatDate, formatDateTime } from './src/components/common/displayLabel';
      `,
      resolveDir: resolve('.'), loader: 'ts',
    },
    outfile: output, bundle: true, platform: 'browser', format: 'esm',
    define: { 'import.meta.env.VITE_USE_MOCK_API': '"true"', 'import.meta.env.VITE_API_BASE_URL': '"/api"' },
  });
  const storage = new Map();
  globalThis.sessionStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  let expired = false;
  globalThis.window = { dispatchEvent: event => { if (event.type === 'session-expired') expired = true; } };
  const { apiClient, ApiError, emailApi, hrApi, dashboardApi, taskSchema, formatDate, formatDateTime } =
    await import(pathToFileURL(output).href);
  async function check(name, test) {
    await test();
    passed++;
    console.log('PASS ' + name);
  }
  const failWith = status => {
    apiClient.defaults.adapter = async config => {
      const error = new Error('Internal Server Error /private/debug');
      error.config = config;
      if (status) error.response = { status, data: { message: error.message } };
      throw error;
    };
  };
  await check('No application mock dependency, including when the old mock flag is true', async () => {
    assert.notEqual(typeof apiClient.defaults.adapter, 'function');
    const scan = async directory => {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const file = join(directory, entry.name);
        if (entry.isDirectory()) await scan(file);
        else if (/\.tsx?$/.test(entry.name)) assert.doesNotMatch(await readFile(file, 'utf8'), /mockCoreApi|mockAxiosAdapter|VITE_USE_MOCK_API|demo123/);
      }
    };
    await scan('src');
  });
  await check('Email read failures propagate instead of using local configuration', async () => {
    storage.set('emailNotificationConfig', '{"isEnabled":true}');
    failWith(500);
    await assert.rejects(emailApi.getConfig(), error => error instanceof ApiError && !error.message.includes('Internal Server'));
  });
  await check('Email save failures never report a locally saved success', async () => {
    failWith(500);
    const previous = storage.get('emailNotificationConfig');
    await assert.rejects(emailApi.updateConfig({ isEnabled: false }));
    assert.equal(storage.get('emailNotificationConfig'), previous);
  });
  await check('HR scorecard failure propagates instead of manufacturing scores', async () => {
    failWith(403);
    await assert.rejects(hrApi.getScorecards(), error => error.status === 403);
  });
  await check('An empty scorecard response remains empty', async () => {
    apiClient.defaults.adapter = async config => ({ config, status: 200, statusText: 'OK', headers: {}, data: { success: true, data: [] } });
    assert.deepEqual(await hrApi.getScorecards(), []);
  });
  await check('HR overview falls back only for a missing endpoint', async () => {
    failWith(403);
    await assert.rejects(dashboardApi.getHrOverview(), error => error.status === 403);
  });
  await check('Network failures have an actionable public message', async () => {
    failWith();
    await assert.rejects(emailApi.getConfig(), /kiểm tra mạng/);
  });
  await check('Expired sessions clear the matching token and notify the app', async () => {
    storage.set('accessToken', 'test-session');
    failWith(401);
    await assert.rejects(emailApi.getConfig(), /hết hạn/);
    assert.equal(storage.get('accessToken'), undefined);
    assert.equal(expired, true);
  });
  await check('Impossible calendar dates are rejected', async () => {
    const result = taskSchema.safeParse({ title: 'Công việc hợp lệ', workload: 'MEDIUM', projectId: '1', priority: 'MEDIUM', startDate: '2026-02-30', dueDate: '2026-03-01' });
    assert.equal(result.success, false);
    assert.equal(result.error.issues.some(issue => issue.path[0] === 'startDate'), true);
  });
  await check('Malformed dates never display Invalid Date', async () => {
    assert.equal(formatDate('2026-02-30'), 'Chưa có ngày');
    assert.equal(formatDateTime('invalid'), 'Chưa có thời gian');
  });
  console.log(passed + ' regression checks passed.');
} finally {
  await rm(directory, { recursive: true, force: true });
}
