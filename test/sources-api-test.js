#!/usr/bin/env node
/**
 * 第 10 周：多源状态接口（集成测试，隔离实例，不碰 8080 / 真实 data/）
 *
 * 锁死当堂验证：
 *   · 补传数据按原观测时间解释（old ts → stale，age≈120s）；
 *   · GNSS no_fix 不写成设备故障（status=no_fix），且保留 last_fix；
 *   · 无证据不补造位置（no_fix/未成功 sample 为空）；
 *   · motion/network 由真实板端帧更新；position 只接受回放注入。
 */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-src-${process.pid}`);
const CFG = path.join(__dirname, '.test-config.json');
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ✓', m + (extra ? '  -> ' + extra : '')); } else { fail++; console.error('  ✗', m + (extra ? '  -> ' + extra : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function req(port, method, p, body, t = 20000) {
  return new Promise((resolve, reject) => {
    const s = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: s == null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }, timeout: t }, (res) => {
      const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => { const x = Buffer.concat(cs).toString('utf8'); let j = null; try { j = JSON.parse(x || '{}'); } catch (_) {} resolve({ status: res.statusCode, json: j, text: x }); });
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject); if (s != null) r.write(s); r.end();
  });
}
function portFree(p) { return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.once('listening', () => s.close(() => res(true))); s.listen(p, '127.0.0.1'); }); }
async function pickPort(start = 8170) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }
let seq = 4000;
async function injectSensor(port, { ts, rssi = -45, acc = [0.1, 0.2, 9.8] } = {}) {
  seq++;
  return req(port, 'POST', '/api/data', { device: 'S3EYE-GROUP01', seq, ts: ts != null ? ts : Date.now(), acc_x_g: acc[0], acc_y_g: acc[1], acc_z_g: acc[2], rssi });
}
const srcOf = (r, name) => ((r.json && r.json.sources) || []).find((s) => s.source === name) || {};

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/source-status\.js'\)/.test(ssrc), 'server.js 引入 lib/source-status.js');
  ok(/api\/sources\/observe/.test(ssrc) && /api\/sources'/.test(ssrc), '有 /api/sources 与 /observe 路由');

  const port = await pickPort();
  const srv = startServer(port);
  const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`);
  if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);

  try {
    console.log('\n— ① 初始：全部未尝试 —');
    let r = await req(port, 'GET', '/api/sources');
    ok(r.status === 200 && (r.json.sources || []).length === 3, '返回三个来源');
    ok(['motion', 'network', 'position'].every((n) => srcOf(r, n).status === 'not_attempted'), '初始全部 not_attempted');

    console.log('\n— ② 真实板端帧 → motion/network 成功 —');
    await injectSensor(port, { ts: Date.now() });
    await sleep(400);
    r = await req(port, 'GET', '/api/sources');
    ok(srcOf(r, 'motion').status === 'success', 'motion 成功', srcOf(r, 'motion').status);
    ok(srcOf(r, 'network').status === 'success', 'network 成功', srcOf(r, 'network').status);
    ok(srcOf(r, 'motion').observed_at > 0 && srcOf(r, 'motion').received_at > 0, 'motion 带观测与接收时间');

    console.log('\n— ③ 补传旧帧 → 按观测时间算 age=陈旧 —');
    await injectSensor(port, { ts: Date.now() - 120000 });
    await sleep(400);
    r = await req(port, 'GET', '/api/sources');
    const m = srcOf(r, 'motion');
    ok(m.status === 'stale', '旧板端时间 → motion stale', m.status);
    ok(m.age_ms >= 115000, 'age≈120s（按 observed_at，不冒充新鲜）', String(m.age_ms));

    console.log('\n— ④ position 回放：旧位置 success → stale + last_fix —');
    let o = await req(port, 'POST', '/api/sources/observe', { source: 'position', status: 'success', observed_at: Date.now() - 120000, lat: 31.2304, lon: 121.4737, label: '旧位置' });
    ok(o.status === 200 && o.json.ok, '注入旧位置成功');
    r = await req(port, 'GET', '/api/sources');
    let p = srcOf(r, 'position');
    ok(p.status === 'stale' && p.last_fix && p.last_fix.sample.lat === 31.2304, 'position stale + 保留 last_fix', p.status);

    console.log('\n— ⑤ no_fix 不写成设备故障；保留上次有效位置；不补造 —');
    await req(port, 'POST', '/api/sources/observe', { source: 'position', status: 'no_fix', observed_at: Date.now() });
    r = await req(port, 'GET', '/api/sources');
    p = srcOf(r, 'position');
    ok(p.status === 'no_fix', '★ 本次 no_fix（不是 failed）', p.status);
    ok(p.sample == null, 'no_fix 当前样本为空（不补造位置）');
    ok(p.last_fix && p.last_fix.sample.lat === 31.2304, '保留上次有效位置 last_fix');

    console.log('\n— ⑥ 网络在线但位置未更新（并存独立）—');
    await injectSensor(port, { ts: Date.now() });   // 让 network 恢复 success
    await sleep(400);
    r = await req(port, 'GET', '/api/sources');
    ok(srcOf(r, 'network').status === 'success' && srcOf(r, 'position').status === 'no_fix', 'network=success 且 position=no_fix 并存');

    console.log('\n— ⑦ 注入限制与校验 —');
    ok((await req(port, 'POST', '/api/sources/observe', { source: 'motion', status: 'success', observed_at: Date.now() })).status === 400, 'motion 不允许注入（400）');
    ok((await req(port, 'POST', '/api/sources/observe', { source: 'position', status: 'success', observed_at: Date.now() })).status === 400, 'success 缺 lat/lon → 400（无证据不补造）');
    ok((await req(port, 'POST', '/api/sources/observe', { source: 'position', status: 'weird', observed_at: Date.now() })).status === 400, '非法状态 → 400');

    console.log('\n— ⑧ 原始观测可回查 —');
    r = await req(port, 'GET', '/api/sources/observations');
    ok(r.status === 200 && (r.json.observations || []).length >= 4, '观测记录可回查', String((r.json.observations || []).length));
  } finally {
    cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
