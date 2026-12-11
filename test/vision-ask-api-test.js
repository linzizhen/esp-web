#!/usr/bin/env node
/**
 * 第 9 周：主动询问接口（集成测试，隔离实例，不碰 8080 / 真实 data/）
 *
 * 锁死课程两条当堂验证：
 *   · 误判能纠正：POST /api/vision/correct 写 human_label 并解除询问（ask_resolved）；
 *   · 用户拒绝后不反复打扰：ignore → 冷却内再次不可用不再产生询问。
 * 另覆盖：确认重拍（confirmed）、语音口令应答（不用/重拍）、去重。
 *
 * 手法：把 visionThresholds.blurLaplacian 调到极大，使任何「已采集」的噪声帧
 * 都被本地指标判为 blurred（→ outcome=blocked → 触发询问），无需真实坏画面。
 */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, `.test-data-vask-${process.pid}`);
const CONFIG_FIXTURE = path.join(__dirname, '.test-config.json');
const NOISE = fs.readFileSync(path.join(__dirname, '.fixture-noise.jpg'));
/* 本地图像指标依赖 Pillow（python）。没有它时服务端会如实返回 unknown，
 * 「噪声帧必判 blurred」这个手法就失效 —— 此时明确「跳过 ≠ 通过」。 */
const VISION_PY = process.env.VISION_PY || process.env.ASR_VOSK_PYTHON || path.join(ROOT, '..', '.asr-venv', 'Scripts', 'python.exe');
try {
  require('node:child_process').execFileSync(VISION_PY, ['-c', 'from PIL import Image'], { stdio: 'ignore', timeout: 20000 });
} catch (_) {
  console.log('  [跳过] 本机 python 缺少 Pillow（或找不到 ' + VISION_PY + '）—— 图像指标不可用，跳过 ≠ 通过');
  process.exit(0);
}

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ✓', m + (extra ? '  -> ' + extra : '')); } else { fail++; console.error('  ✗', m + (extra ? '  -> ' + extra : '')); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function httpReq(port, method, p, body, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const s = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: s == null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }, timeout: timeoutMs }, (res) => {
      const cs = []; res.on('data', (c) => cs.push(c));
      res.on('end', () => { const text = Buffer.concat(cs).toString('utf8'); let json = null; try { json = JSON.parse(text || '{}'); } catch (_) {} resolve({ status: res.statusCode, text, json }); });
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject);
    if (s != null) r.write(s); r.end();
  });
}
function portFree(port) { return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.once('listening', () => s.close(() => res(true))); s.listen(port, '127.0.0.1'); }); }
async function pickPort(start = 8160) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('端口全被占用'); }

function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(CONFIG_FIXTURE, 'utf8'));
  cfg.mockDevice = true; cfg.autoDetect = false; cfg.autoReconnect = false; cfg.httpPort = port; cfg.snapshotKeep = 5;
  cfg.visionEnabled = false;
  cfg.visionAskEnabled = true; cfg.visionAskCooldownMs = 800; cfg.visionAskTimeoutMs = 60000;
  cfg.visionThresholds = { darkLuma: -1, brightLuma: 1e9, maxGrayLevels: 0, minEntropy: 0, blurLaplacian: 1e9, softLaplacian: 1e9 };
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), 'utf8');
  const env = Object.assign({}, process.env, {
    PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR,
    NL_CONFIG_PATH: path.join(__dirname, '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0',
    VISION_ENABLED: '0', VISION_ASK_ENABLED: '1', VISION_ASK_COOLDOWN_MS: '800', VISION_ASK_TIMEOUT_MS: '60000',
    SNAPSHOT_WINDOW_MS: '3000',
  });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port, timeoutMs = 20000) { const t0 = Date.now(); while (Date.now() - t0 < timeoutMs) { try { const r = await httpReq(port, 'GET', '/api/state'); if (r.status === 200) return true; } catch (_) {} await sleep(200); } return false; }

let seq = 9000;
async function captureUnusable(port) {
  const b = await httpReq(port, 'POST', '/api/cam', { action: 'shot', trigger: 'ui' });
  if (!b.json || !b.json.ok) return { ok: false, err: 'shot_not_ok', raw: b.text };
  seq++;
  await httpReq(port, 'POST', '/api/data', { type: 'frame', device: 'S3EYE-GROUP01', seq, size: '320x240', len: NOISE.length, jpeg: NOISE.toString('base64'), shot: 1 });
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    const c = await httpReq(port, 'GET', '/api/cam');
    const st = c.json && c.json.shot && c.json.shot.state;
    if (st === 'captured') return { ok: true, shot: c.json.shot };
    if (st === 'failed' || st === 'blocked') return { ok: false, err: st };
  }
  return { ok: false, err: 'capture_timeout' };
}
async function infer(port, shotId) { return httpReq(port, 'POST', '/api/vision/infer', { shot_id: shotId, trigger: 'ui' }); }

(async () => {
  console.log('\n— ⓪ 静态契约 —');
  const ssrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  ok(/require\('\.\/lib\/vision-ask\.js'\)/.test(ssrc), 'server.js 引入 lib/vision-ask.js');
  ok(/api\/vision\/ask\/respond/.test(ssrc) && /api\/vision\/ask\/voice/.test(ssrc), '有 ask/respond 与 ask/voice 路由');

  const port = await pickPort();
  const srv = startServer(port);
  const ready = await waitReady(port);
  ok(ready, `隔离实例已就绪（端口 ${port}）`);
  if (!ready) { srv.kill(); process.exit(1); }
  const cleanup = () => { try { srv.kill(); } catch (_) {} };
  process.on('exit', cleanup);

  try {
    console.log('\n— ① 不可用画面 → 主动询问（去重）—');
    const c1 = await captureUnusable(port);
    ok(c1.ok, '采集到一张「已 captured」的噪声帧', c1.err || '');
    const i1 = await infer(port, c1.shot.shot_id);
    const rec1 = i1.json && i1.json.record;
    ok(i1.status === 200 && rec1 && rec1.usability === 'blurred', '本地指标判为 blurred', rec1 && rec1.usability);
    ok(i1.json.ask && i1.json.ask.state === 'pending', '★ 产生 pending 主动询问', i1.json.ask_reason);
    ok(i1.json.ask.inference_id === rec1.inference_id && i1.json.ask.shot_id === c1.shot.shot_id, '询问绑定 inference / shot');
    const again = await infer(port, c1.shot.shot_id);
    ok(again.json.ask && again.json.ask.ask_id === i1.json.ask.ask_id, '同一 inference 再推理 → 复用同一询问（去重）');

    console.log('\n— ② 忽略 → 冷却内不再打扰 —');
    const askA = i1.json.ask;
    const rg = await httpReq(port, 'POST', '/api/vision/ask/respond', { ask_id: askA.ask_id, decision: 'ignore', via: 'ui' });
    ok(rg.status === 200 && rg.json.ask.state === 'ignored', '忽略 → ignored');
    const gAsk = await httpReq(port, 'GET', '/api/vision/ask');
    ok(gAsk.json.ask === null && gAsk.json.cooldown.active === true, '无 pending + 冷却生效');

    const c2 = await captureUnusable(port);
    const i2 = await infer(port, c2.shot.shot_id);
    ok(i2.json.ask === null && i2.json.ask_reason === 'cooldown', '★ 冷却内新的不可用不再询问', i2.json.ask_reason);

    console.log('\n— ③ 冷却过期 → 确认重拍（confirmed）—');
    await sleep(900);
    const c3 = await captureUnusable(port);
    const i3 = await infer(port, c3.shot.shot_id);
    ok(i3.json.ask && i3.json.ask.state === 'pending', '冷却过期后可再次询问');
    const rc = await httpReq(port, 'POST', '/api/vision/ask/respond', { ask_id: i3.json.ask.ask_id, decision: 'confirm', via: 'button' });
    ok(rc.status === 200 && rc.json.ask.state === 'confirmed', '确认 → confirmed');
    const cd = await httpReq(port, 'GET', '/api/vision/ask');
    ok(cd.json.cooldown.active === false, '确认不进入冷却');

    console.log('\n— ④ 语音口令应答（不用）—');
    const c4 = await captureUnusable(port);
    const i4 = await infer(port, c4.shot.shot_id);
    ok(i4.json.ask && i4.json.ask.state === 'pending', '新询问 pending');
    const v = await httpReq(port, 'POST', '/api/vision/ask/voice', { text: '不用了' });
    ok(v.status === 200 && v.json.acted === true && v.json.ask && v.json.ask.state === 'ignored', '语音「不用了」→ 忽略', v.json.reason || '');

    console.log('\n— ⑤ 误判可纠正：correct 解除询问 —');
    await sleep(900);
    const c5 = await captureUnusable(port);
    const i5 = await infer(port, c5.shot.shot_id);
    ok(i5.json.ask && i5.json.ask.state === 'pending', '新询问 pending');
    const cor = await httpReq(port, 'POST', '/api/vision/correct', { inference_id: i5.json.record.inference_id, human_label: '其实画面可用（误判纠正）' });
    ok(cor.status === 200 && cor.json.ok === true && cor.json.ask_resolved === true, '★ 纠正解除询问 ask_resolved=true', String(cor.json.ask_resolved));
    const afterCor = await httpReq(port, 'GET', '/api/vision/ask');
    ok(afterCor.json.ask === null, '纠正后无 pending');

    console.log('\n— ⑥ 记录可回查 —');
    const list = await httpReq(port, 'GET', '/api/vision/asks');
    const states = (list.json.asks || []).map((a) => a.state);
    ok(list.json.asks.length >= 4, '询问记录累计（忽略/确认/语音/纠正）', String(list.json.asks.length));
    ok(states.includes('ignored') && states.includes('confirmed') && states.includes('resolved_by_correction'), '含 ignored / confirmed / resolved_by_correction', states.join(','));
  } finally {
    cleanup(); await sleep(100); fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }

  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
