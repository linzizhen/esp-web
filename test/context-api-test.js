#!/usr/bin/env node
/** 第 11 周：交互上下文接口（隔离实例，不碰 8080 / 真实 data/） */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-ctx-${process.pid}`);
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
async function pickPort(start = 8190) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json'); const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }
let seq = 6000;
async function injectSensor(port, acc) { seq++; return req(port, 'POST', '/api/data', { device: 'S3EYE-GROUP01', seq, ts: Date.now(), acc_x_g: acc[0], acc_y_g: acc[1], acc_z_g: acc[2], rssi: -40 }); }
const observe = (port, body) => req(port, 'POST', '/api/sources/observe', body);

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/context-engine\.js'\)/.test(ssrc), 'server.js 引入 lib/context-engine.js');
  ok(/\/api\/context/.test(ssrc), '有 /api/context 路由');

  const port = await pickPort(); const srv = startServer(port); const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`); if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);
  try {
    console.log('\n— ① 静止 + 陈旧位置 → stale，不冒充当前 —');
    await injectSensor(port, [0.05, 0.02, 0.99]);
    await observe(port, { source: 'position', status: 'success', observed_at: Date.now() - 120000, lat: 31.23, lon: 121.47 });
    await sleep(400);
    let r = await req(port, 'GET', '/api/context');
    ok(r.status === 200 && r.json.rule_version === 'ctx-rules-v1', '返回三层 + 规则版本');
    ok((r.json.observations || []).length === 3, '原始观测层 3 来源', String((r.json.observations || []).length));
    ok(r.json.derived.motion === 'still', 'motion=still', r.json.derived.motion);
    ok(r.json.derived.position === 'stale', 'position=stale', r.json.derived.position);
    ok(r.json.derived.network === 'online', 'network=online');
    ok((r.json.pending || []).some((p) => p.needs === 'position'), '产生位置待确认');
    const txt1 = JSON.stringify(r.json);
    ok(!/当前位置：/.test(txt1) && /不是当前位置/.test(txt1), '★ 陈旧坐标标「不是当前位置」');
    ok(!/危险/.test(txt1) && !/安全/.test(txt1), '★ 全文无危险/安全字样');
    ok((r.json.known_facts || []).some((f) => f.kind === 'derived') && (r.json.known_facts || []).some((f) => f.kind === 'observed'), '已知事实含 derived 与 observed');

    console.log('\n— ② no_fix → 保留上次有效位置 —');
    await observe(port, { source: 'position', status: 'no_fix', observed_at: Date.now() });
    r = await req(port, 'GET', '/api/context');
    ok(r.json.derived.position === 'no_fix', 'position=no_fix', r.json.derived.position);
    ok(/上次有效位置/.test(JSON.stringify(r.json.known_facts)), '提及上次有效位置');

    console.log('\n— ③ 移动 + 旧位置 → 冲突 —');
    await observe(port, { source: 'position', status: 'success', observed_at: Date.now() - 120000, lat: 31.23, lon: 121.47 });
    await injectSensor(port, [1.5, 0.5, 0.5]);
    await sleep(400);
    r = await req(port, 'GET', '/api/context');
    ok(r.json.derived.motion === 'moving', 'motion=moving', r.json.derived.motion);
    ok((r.json.conflicts || []).some((c) => c.type === 'moving_with_stale_position'), '检出「移动但位置陈旧」冲突');
  } finally { cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
