#!/usr/bin/env node
/**
 * 第 9 周：完整任务测试（人工执行；隔离实例，不碰 8080 / 真实 data/）
 *
 * 用法：node test/manual/week9-task-run.js
 *
 * 跑一条完整任务时间线并输出原始记录：
 *   采集（不可用）→ 推理 → 主动询问 → 用户忽略 → 冷却内不再打扰 → 冷却过期
 *   → 再采集 → 确认重拍；每一步记录时间戳与关键字段，写入
 *   docs/week9-task-run-record.json，并把问题按 model / device / interaction 归类。
 *
 * 手法：把 blurLaplacian 调到极大，让「已采集」的噪声帧被判 blurred 以触发询问。
 */
'use strict';
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(__dirname, '..', `.test-data-w9run-${process.pid}`);
const CFG_FIX = path.join(__dirname, '..', '.test-config.json');
const NOISE = fs.readFileSync(path.join(__dirname, '..', '.fixture-noise.jpg'));
const OUT = path.resolve(process.env.WEEK_TASK_OUT || path.join(ROOT, 'docs', 'week9-task-run-record.json'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function req(port, method, p, body) {
  return new Promise((resolve, reject) => {
    const s = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: s == null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) }, timeout: 20000 }, (res) => {
      const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => { const t = Buffer.concat(cs).toString('utf8'); let j = null; try { j = JSON.parse(t || '{}'); } catch (_) {} resolve({ status: res.statusCode, json: j, text: t }); });
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', reject); if (s != null) r.write(s); r.end();
  });
}
function portFree(p) { return new Promise((res) => { const s = net.createServer(); s.once('error', () => res(false)); s.once('listening', () => s.close(() => res(true))); s.listen(p, '127.0.0.1'); }); }
async function pickPort(start = 8180) { for (let p = start; p < start + 20; p++) if (await portFree(p)) return p; throw new Error('no port'); }
function startServer(port) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true }); fs.mkdirSync(DATA_DIR, { recursive: true });
  const cfgPath = path.join(DATA_DIR, 'config.json');
  const cfg = JSON.parse(fs.readFileSync(CFG_FIX, 'utf8'));
  Object.assign(cfg, { mockDevice: true, autoDetect: false, autoReconnect: false, httpPort: port, snapshotKeep: 5, visionEnabled: false, visionAskEnabled: true, visionAskCooldownMs: 800, visionAskTimeoutMs: 60000, visionThresholds: { darkLuma: -1, brightLuma: 1e9, maxGrayLevels: 0, minEntropy: 0, blurLaplacian: 1e9, softLaplacian: 1e9 } });
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  const env = Object.assign({}, process.env, { PORT: String(port), HOST: '127.0.0.1', CONFIG_PATH: cfgPath, DATA_DIR, NL_CONFIG_PATH: path.join(__dirname, '..', '.test-nl-local-absent.json'), NL_ENDPOINT: '', NL_API_KEY: '', ASR_ENABLED: '0', VISION_ENABLED: '0', VISION_ASK_ENABLED: '1', VISION_ASK_COOLDOWN_MS: '800', VISION_ASK_TIMEOUT_MS: '60000', SNAPSHOT_WINDOW_MS: '3000' });
  return spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
}
async function waitReady(port) { const t0 = Date.now(); while (Date.now() - t0 < 20000) { try { if ((await req(port, 'GET', '/api/state')).status === 200) return true; } catch (_) {} await sleep(200); } return false; }
let seq = 7000;
async function capture(port) {
  const b = await req(port, 'POST', '/api/cam', { action: 'shot', trigger: 'ui' });
  seq++;
  await req(port, 'POST', '/api/data', { type: 'frame', device: 'S3EYE-GROUP01', seq, size: '320x240', len: NOISE.length, jpeg: NOISE.toString('base64'), shot: 1 });
  for (let i = 0; i < 20; i++) { await sleep(200); const c = await req(port, 'GET', '/api/cam'); const st = c.json && c.json.shot && c.json.shot.state; if (st === 'captured') return c.json.shot; if (st === 'failed' || st === 'blocked') return null; }
  return null;
}

(async () => {
  const port = await pickPort();
  const srv = startServer(port);
  const timeline = [];
  const issues = { model: [], device: [], interaction: [] };
  const log = (step, data) => timeline.push(Object.assign({ t: new Date().toISOString(), step }, data));
  try {
    if (!await waitReady(port)) { console.error('实例起不来'); process.exit(1); }
    log('instance_ready', { port });

    const s1 = await capture(port); if (!s1) throw new Error('capture1 failed');
    log('capture_1', { shot_id: s1.shot_id, bytes: s1.bytes });
    const i1 = await req(port, 'POST', '/api/vision/infer', { shot_id: s1.shot_id, trigger: 'ui' });
    const r1 = i1.json.record;
    log('infer_1', { inference_id: r1.inference_id, usability: r1.usability, outcome: r1.outcome, ask: i1.json.ask && i1.json.ask.ask_id, ask_reason: i1.json.ask_reason });
    if (!i1.json.ask) issues.interaction.push('不可用画面未触发主动询问');

    const ask1 = i1.json.ask;
    const ign = await req(port, 'POST', '/api/vision/ask/respond', { ask_id: ask1.ask_id, decision: 'ignore', via: 'ui' });
    log('respond_ignore', { ask_id: ask1.ask_id, state: ign.json.ask && ign.json.ask.state });

    const s2 = await capture(port);
    const i2 = await req(port, 'POST', '/api/vision/infer', { shot_id: s2.shot_id, trigger: 'ui' });
    log('infer_during_cooldown', { ask: i2.json.ask, ask_reason: i2.json.ask_reason, cooldown: i2.json.cooldown });
    if (i2.json.ask) issues.interaction.push('冷却期内仍重复询问（不尊重拒绝）');

    await sleep(900);
    const s3 = await capture(port);
    const i3 = await req(port, 'POST', '/api/vision/infer', { shot_id: s3.shot_id, trigger: 'ui' });
    log('infer_after_cooldown', { ask: i3.json.ask && i3.json.ask.ask_id, usability: i3.json.record.usability });
    if (!i3.json.ask) issues.interaction.push('冷却过期后仍不再询问');
    if (i3.json.ask) {
      const cf = await req(port, 'POST', '/api/vision/ask/respond', { ask_id: i3.json.ask.ask_id, decision: 'confirm', via: 'button' });
      log('respond_confirm', { ask_id: i3.json.ask.ask_id, state: cf.json.ask && cf.json.ask.state });
    }

    const list = await req(port, 'GET', '/api/vision/asks');
    log('ask_records', { count: (list.json.asks || []).length, states: (list.json.asks || []).map((a) => a.state) });

    const result = {
      generated_at: new Date().toISOString(),
      round: process.env.WEEK_TASK_ROUND || 'week9-system',
      participant_type: 'system_rehearsal（系统演练，非真人受试者）',
      scenario: '画面不可用 → 主动询问 → 忽略 → 冷却 → 确认重拍',
      run_location: { capture: '板端 OV2640（模拟帧）', usability_metrics: '本机 python', model: '云端（默认关闭）', ask: '本机服务端 + 浏览器' },
      timeline,
      issues,
      issues_summary: Object.values(issues).every((a) => a.length === 0) ? '未发现 model/device/interaction 类问题' : issues,
    };
    fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
    console.log('已写入', OUT);
    console.log(JSON.stringify(result.issues, null, 2));
  } catch (e) {
    console.error('任务失败：', e.message); process.exitCode = 1;
  } finally {
    try { srv.kill(); } catch (_) {}
    await sleep(100);
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
})();
