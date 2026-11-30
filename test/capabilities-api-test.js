#!/usr/bin/env node
/** 第 13 周：能力目录 / 目标端推理 / 离线降级（隔离实例） */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-cap-${process.pid}`);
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
async function pickPort(start = 8230) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json'); const cfg = JSON.parse(fs.readFileSync(CFG, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '0', TARGET_INFER_URL: '' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/capabilities\.js'\)/.test(ssrc) && /require\('\.\/lib\/target-infer\.js'\)/.test(ssrc), 'server 引入 capabilities/target-infer');
  ok(/\/api\/capabilities\/mode/.test(ssrc) && /\/api\/target-infer/.test(ssrc), '有 /api/capabilities/mode 与 /api/target-infer');
  ok(/capabilities\.isOffline\(\)/.test(ssrc) && /localIntent\(/.test(ssrc), '★ NL 离线降级到本地意图');

  const port = await pickPort(); const srv = startServer(port); const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`); if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} }; process.on('exit', cleanup);
  try {
    console.log('\n— ① 在线：能力表三分组 —');
    let r = await req(port, 'GET', '/api/capabilities');
    ok(r.status === 200 && r.json.mode === 'online', '默认在线');
    ok((r.json.capabilities || []).length >= 12, '能力项 >= 12', String((r.json.capabilities || []).length));
    ok(r.json.groups && r.json.groups.device.length && r.json.groups.edge_host.length && r.json.groups.cloud.length, '三分组都有');
    ok((r.json.capabilities || []).filter((c) => c.requiresNetwork).every((c) => c.runsOn === 'cloud'), '需联网均为 cloud');

    console.log('\n— ② 断网：云端不可用、本地可用 —');
    let m = await req(port, 'POST', '/api/capabilities/mode', { offline: true });
    ok(m.status === 200 && m.json.mode === 'offline', '切到离线');
    const caps = m.json.capabilities;
    ok(caps.filter((c) => c.runsOn === 'cloud').every((c) => c.available === false), '★ 离线云端全部不可用');
    ok(caps.filter((c) => c.runsOn === 'device').every((c) => c.available === true), '离线设备端可用');
    ok(caps.filter((c) => c.runsOn === 'edge_host').every((c) => c.available === true), '★ 离线边缘主机可用');

    console.log('\n— ③ 断网后 NL 走本地基础反馈 —');
    const nl = await req(port, 'POST', '/api/nl', { text: '当前温度' });
    ok(nl.status === 200 && nl.json.engine === 'local_rules' && nl.json.offline === true, '★ NL engine=local_rules 且 offline');
    ok(/温度|本地/.test(nl.json.reply || ''), '返回本地基础反馈', nl.json.reply);

    console.log('\n— ④ 目标端推理（无抓拍 → 明确报错，不伪造） —');
    const ti = await req(port, 'POST', '/api/target-infer', {});
    ok(ti.status === 400 && /no_captured_shot|captured/.test(JSON.stringify(ti.json)), '无抓拍时明确 400（不伪造推理）', String(ti.status));

    console.log('\n— ⑤ 恢复在线 —');
    m = await req(port, 'POST', '/api/capabilities/mode', { offline: false });
    ok(m.json.mode === 'online' && m.json.capabilities.filter((c) => c.runsOn === 'cloud').every((c) => c.available === true), '恢复在线云端可用');
  } finally { cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
