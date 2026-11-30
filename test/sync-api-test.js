#!/usr/bin/env node
/** 第 14 周：离线待同步接口（隔离实例；回环模拟远端 + 状态注入） */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-sync-${process.pid}`);
const CFG = path.join(__dirname, '.test-config.json');
let pass = 0, fail = 0;
const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function req(port, method, p, body, t = 20000) {
  return new Promise((resolve, reject) => {
    const s = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: s == null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }, timeout: t }, (res) => { const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => { const x = Buffer.concat(cs).toString('utf8'); let j = null; try { j = JSON.parse(x || '{}'); } catch (_) {} resolve({ status: res.statusCode, json: j, text: x }); }); });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject); if (s != null) r.write(s); r.end();
  });
}
function portFree(p) { return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.once('listening', () => s.close(() => res(true))); s.listen(p, '127.0.0.1'); }); }
async function pickPort(start = 8250) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json'); const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0', SYNC_LOOPBACK_DEMO: '1', SYNC_MAX_MESSAGES: '6', SYNC_COMMAND_TTL_MS: '200' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/outbox\.js'\)/.test(ssrc), 'server 引入 lib/outbox.js');
  ok(/\/api\/sync\/status/.test(ssrc) && /\/api\/outbox\/enqueue/.test(ssrc) && /\/api\/remote-mock\/ingest/.test(ssrc), '有 /api/sync* + 回环 ingest');

  const port = await pickPort(); const srv = startServer(port); const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`); if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);
  try {
    console.log('\n— ① 初始：回环模拟远端 —');
    let r = await req(port, 'GET', '/api/sync/status');
    ok(r.json.remote === 'loopback_mock' && r.json.loopbackDemo === true, '远端=loopback_mock（标注模拟）', r.json.remote);

    console.log('\n— ② 断网入队：本地保存但不得显示已收 —');
    await req(port, 'POST', '/api/sync/mode', { offline: true });
    await req(port, 'POST', '/api/outbox/enqueue', { kind: 'observation', payload: { demo: true }, observed_at: Date.now() - 120000 });
    await req(port, 'POST', '/api/sync/retry', {});
    r = await req(port, 'GET', '/api/sync/status');
    ok(r.json.remote === 'simulated_offline', 'remote=simulated_offline');
    ok((r.json.counts.acked || 0) === 0, '★ 断网时 acked=0（本地≠远端已收）', JSON.stringify(r.json.counts));
    ok((r.json.counts.pending || 0) + (r.json.counts.failed || 0) >= 1, '消息仍本地保存（pending/failed）');

    console.log('\n— ③ 恢复后重试 → acked + backfill —');
    await req(port, 'POST', '/api/sync/mode', { offline: false });
    await req(port, 'POST', '/api/sync/retry', {});
    r = await req(port, 'GET', '/api/outbox');
    const m = (r.json.messages || [])[0];
    ok(m && m.status === 'acked', '恢复后 → acked', m && m.status);
    ok(m && m.backfill === true && m.acked_at > m.observed_at, '★ 旧数据标 backfill，原始时间≠补传时间');

    console.log('\n— ④ 命令超期 → expired —');
    await req(port, 'POST', '/api/outbox/enqueue', { kind: 'command', payload: { cmd: 'collect' } });
    await sleep(350);
    await req(port, 'POST', '/api/sync/retry', {});
    r = await req(port, 'GET', '/api/sync/status');
    ok((r.json.counts.expired || 0) >= 1, '★ 超期命令 expired', String(r.json.counts.expired));

    console.log('\n— ⑤ 队列满：丢最旧并显式告警 —');
    for (let i = 0; i < 8; i++) await req(port, 'POST', '/api/outbox/enqueue', { kind: 'observation', payload: { i }, observed_at: Date.now() });
    r = await req(port, 'GET', '/api/sync/status');
    ok((r.json.counts.dropped || 0) >= 1, '★ 队列满丢弃计数可见（不静默）', String(r.json.counts.dropped));
    ok((r.json.dropped || []).length >= 1 && r.json.dropped[0].reason === 'queue_full', '丢弃记录含原因');
  } finally { cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
