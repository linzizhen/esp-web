#!/usr/bin/env node
/**
 * 第 15 周：系统联调 — 确定性异常序列（重复/乱序/取消/超时/服务不可用）。
 * 隔离实例；每例记录 {case, component, reason, pass, detail}；可写 JSON 记录。
 */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-w15-${process.pid}`);
const CFG = path.join(__dirname, '.test-config.json');
const records = [];
let pass = 0, fail = 0;
function rec(c, component, reason, okflag, detail) { records.push({ case: c, component, reason, pass: !!okflag, detail: detail || '' }); if (okflag) { pass++; console.log('  ✓', c + ' [' + component + '/' + reason + ']'); } else { fail++; console.error('  ✗', c + ' [' + component + '/' + reason + '] ' + (detail || '')); } }
function req(port, method, p, body, t = 20000) {
  return new Promise((resolve, reject) => {
    const s = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: s == null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }, timeout: t }, (res) => { const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => { const x = Buffer.concat(cs).toString('utf8'); let j = null; try { j = JSON.parse(x || '{}'); } catch (_) {} resolve({ status: res.statusCode, json: j, text: x }); }); });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject); if (s != null) r.write(s); r.end();
  });
}
function portFree(p) { return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.once('listening', () => s.close(() => res(true))); s.listen(p, '127.0.0.1'); }); }
async function pickPort(start = 8270) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json'); const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0', SYNC_COMMAND_TTL_MS: '80', SYNC_LOOPBACK_DEMO: '' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await new Promise((r) => setTimeout(r, 200)); } return false; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const port = await pickPort(); const srv = startServer(port); const ready = await waitReady(port);
  if (!ready) { srv.kill(); console.error('实例未就绪'); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);
  try {
    console.log('\n— ① 同一帧重复到达 → 去重 —');
    let d0 = (await req(port, 'GET', '/api/diag')).json.lines.duplicate;
    const frame = { device: 'S3EYE-GROUP01', seq: 77777, ts: Date.now(), acc_x_g: 0.1, acc_y_g: 0.2, acc_z_g: 0.99, rssi: -40 };
    await req(port, 'POST', '/api/data', frame);
    await req(port, 'POST', '/api/data', frame);
    await sleep(200);
    const d1 = (await req(port, 'GET', '/api/diag')).json.lines.duplicate;
    rec('同一帧重复到达', 'frame-dedup', 'linesDuplicate+1', d1 >= d0 + 1, `dup ${d0}->${d1}`);

    console.log('\n— ② 同一 help 事件重复 → 不重复提醒 —');
    const h0 = (await req(port, 'GET', '/api/diag')).json.lines.duplicate;
    const help = { type: 'help', event: 'request', help_id: 'h-dup-1', device: 'S3EYE-GROUP01', seq: 80001 };
    await req(port, 'POST', '/api/data', help);
    await req(port, 'POST', '/api/data', help);
    await sleep(200);
    const h1 = (await req(port, 'GET', '/api/diag')).json.lines.duplicate;
    const hp = (await req(port, 'GET', '/api/help')).json.help;
    rec('同一 help 事件重复到达', 'help-dedup', 'linesDuplicate+1', h1 >= h0 + 1, `dup ${h0}->${h1}`);
    rec('help 状态仍为同一 id', 'help-dedup', 'help_id 保持 h-dup-1', hp && hp.help_id === 'h-dup-1', JSON.stringify(hp && hp.help_id));

    console.log('\n— ③ 取消后的迟到结果 → 不复活 —');
    await req(port, 'POST', '/api/voice/state', { stage: 'cancelled', request_id: 'rid-w15-cancel', via: 'ui' });
    const late = await req(port, 'POST', '/api/nl', { text: '当前温度', request_id: 'rid-w15-cancel' });
    rec('取消后迟到结果', 'cancelled-rid', 'late_result_dropped/cancelled', late.json && (late.json.cancelled === true || late.json.reason === 'cancelled_request_id'), JSON.stringify(late.json && late.json.cancelled));

    console.log('\n— ④ 服务不可用（远端未配置）→ 明确失败原因 —');
    const e1 = await req(port, 'POST', '/api/outbox/enqueue', { kind: 'command', payload: { cmd: 'collect' } });
    await req(port, 'POST', '/api/sync/retry', {});
    let ob = (await req(port, 'GET', '/api/outbox')).json;
    let msg1 = (ob.messages || []).find((m) => m.id === e1.json.message.id);
    rec('服务不可用', 'outbox-remote', 'remote_not_configured', msg1 && msg1.status === 'failed' && /remote_not_configured/.test(msg1.last_error || ''), msg1 && msg1.last_error);

    console.log('\n— ⑤ 过期命令 → expired 不执行 —');
    await sleep(120);
    await req(port, 'POST', '/api/sync/retry', {});
    ob = (await req(port, 'GET', '/api/outbox')).json;
    msg1 = (ob.messages || []).find((m) => m.id === e1.json.message.id);
    rec('过期控制任务', 'outbox-command-ttl', 'expired', msg1 && msg1.status === 'expired', msg1 && msg1.status);

    console.log('\n— ⑥ 取消命令 → 不发送 —');
    const e2 = await req(port, 'POST', '/api/outbox/enqueue', { kind: 'command', payload: { cmd: 'collect' } });
    await req(port, 'POST', '/api/outbox/cancel', { id: e2.json.message.id });
    await req(port, 'POST', '/api/sync/retry', {});
    ob = (await req(port, 'GET', '/api/outbox')).json;
    const msg2 = (ob.messages || []).find((m) => m.id === e2.json.message.id);
    rec('取消命令不复活', 'outbox-cancel', 'cancelled', msg2 && msg2.status === 'cancelled', msg2 && msg2.status);

    console.log('\n— ⑦ 乱序（迟到旧观测）→ 历史/陈旧，不冒充实时 —');
    await req(port, 'POST', '/api/data', { device: 'S3EYE-GROUP01', seq: 99001, ts: Date.now() - 120000, acc_x_g: 0.0, acc_y_g: 0.0, acc_z_g: 1.0, rssi: -50 });
    await sleep(200);
    const src = (await req(port, 'GET', '/api/sources')).json.sources || [];
    const mo = src.find((s) => s.source === 'motion');
    rec('乱序迟到观测', 'sources-stale', 'motion=stale', mo && mo.status === 'stale', mo && mo.status);

    const out = { generated_at: new Date().toISOString(), total: records.length, pass, fail, records };
    if (process.env.WEEK15_RECORD) { try { fs.mkdirSync(path.dirname(process.env.WEEK15_RECORD), { recursive: true }); fs.writeFileSync(process.env.WEEK15_RECORD, JSON.stringify(out, null, 2), 'utf8'); } catch (_) {} }
    console.log('\nJSON_RESULT ' + JSON.stringify(out));
  } finally { cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
