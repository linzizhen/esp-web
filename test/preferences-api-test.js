#!/usr/bin/env node
/** 第 12 周：用户偏好接口（隔离实例，不碰 8080 / 真实 data/） */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-pref-${process.pid}`);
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
async function pickPort(start = 8210) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json'); const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/preferences\.js'\)/.test(ssrc), 'server.js 引入 lib/preferences.js');
  ok(/\/api\/preferences'/.test(ssrc) && /\/api\/preferences\/feedback/.test(ssrc), '有 /api/preferences* 路由');
  ok(/preference_suppressed/.test(ssrc) && /preferences\.isSuppressed\('vision_ask:'/.test(ssrc), '★ infer 前查偏好静默（与第 9 周闭环）');
  ok(/preferences\.applyFeedback\(\{ eventKey: 'vision_ask:'/.test(ssrc), '★ ask/respond 写偏好');

  const port = await pickPort(); const srv = startServer(port); const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`); if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);
  try {
    console.log('\n— ① 初始默认 —');
    let r = await req(port, 'GET', '/api/preferences');
    ok(r.status === 200 && r.json.version === 0, '初始版本 0');
    ok(Object.keys(r.json.prefs.muted).length === 0, '初始无静默');

    console.log('\n— ② ignore → 静默并生成版本 —');
    let f = await req(port, 'POST', '/api/preferences/feedback', { event_key: 'vision_ask:low_score', decision: 'ignore' });
    ok(f.status === 200 && f.json.ok && f.json.version === 1, 'ignore 生成版本 1');
    r = await req(port, 'GET', '/api/preferences');
    ok(r.json.prefs.muted['vision_ask:low_score'] !== undefined, '★ 同事件已静默（记住当前选择）');

    console.log('\n— ③ later → snooze 可查 —');
    f = await req(port, 'POST', '/api/preferences/feedback', { event_key: 'vision_ask:blurred', decision: 'later', ttl_ms: 60000 });
    r = await req(port, 'GET', '/api/preferences');
    ok(r.json.prefs.snoozed['vision_ask:blurred'] > Date.now(), 'later 写入 snooze 到期时间');

    console.log('\n— ④ 回退上一版 / 恢复默认 —');
    const cur = r.json.version;
    let rb = await req(port, 'POST', '/api/preferences/rollback', { version: cur - 1 });
    ok(rb.status === 200 && rb.json.ok, '回退成功');
    r = await req(port, 'GET', '/api/preferences');
    ok(r.json.prefs.snoozed['vision_ask:blurred'] === undefined, '回退后该 snooze 消失');
    let rs = await req(port, 'POST', '/api/preferences/reset', {});
    ok(rs.status === 200 && rs.json.ok, '恢复默认成功');
    r = await req(port, 'GET', '/api/preferences');
    ok(Object.keys(r.json.prefs.muted).length === 0 && Object.keys(r.json.prefs.snoozed).length === 0, '★ 清除本轮偏好');

    console.log('\n— ⑤ 版本与统计 —');
    ok(Array.isArray(r.json.versions) && r.json.versions.length >= 3, '保留版本历史', String((r.json.versions || []).length));
    ok(r.json.stats && r.json.stats.feedback >= 3, '统计记录反馈次数', String(r.json.stats && r.json.stats.feedback));

    console.log('\n— ⑥ 校验 —');
    ok((await req(port, 'POST', '/api/preferences/feedback', { event_key: 'x', decision: 'weird' })).status === 400, '非法决策 400');
    ok((await req(port, 'POST', '/api/preferences/feedback', { decision: 'ignore' })).status === 400, '缺 event_key 400');
    ok((await req(port, 'POST', '/api/preferences/rollback', { version: 999 })).status === 400, '回退不存在版本 400');
  } finally { cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
