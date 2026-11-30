#!/usr/bin/env node
/**
 * 第 10 周：多源状态机（纯单元，不起服务、不出网）
 *
 * 锁死课程当堂验证：
 *   · 状态区分：未尝试 / 无有效解(no_fix) / 成功 / 陈旧 / 失败；
 *   · 观测时间 ≠ 接收时间：补传旧数据 age 按 observed_at 算（会陈旧，不冒充新鲜）；
 *   · GNSS no_fix 不写成设备故障；
 *   · 无证据不补造位置（sample / last_fix 为空）。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ✓', m + (extra ? '  -> ' + extra : '')); } else { fail++; console.error('  ✗', m + (extra ? '  -> ' + extra : '')); } };
const TMP = path.join(os.tmpdir(), `source-status-${process.pid}`); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });

let lib; try { lib = require('../lib/source-status.js'); } catch (e) { console.error('\n✗ 无法加载 lib/source-status.js：' + e.message + '\n'); process.exit(1); }
const { createSourceStatus } = lib;

function mk(over = {}) {
  const clock = { t: 1000000 };
  const st = createSourceStatus(Object.assign({
    now: () => clock.t,
    staleMsBySource: { motion: 2000, network: 8000, position: 60000 },
    recordsFile: path.join(TMP, `o-${Math.random().toString(16).slice(2)}.ndjson`),
  }, over));
  return { st, clock };
}

console.log('\n— ① 未尝试 —');
{
  const { st } = mk();
  const s = st.get('position');
  ok(s.status === 'not_attempted', '无任何观测 → not_attempted', s.status);
  ok(s.sample == null && s.last_fix == null, '未尝试时无样本、无上次位置');
  ok(st.list().length === 3, 'list() 返回 motion/network/position 三个来源', String(st.list().length));
}

console.log('\n— ② 成功 / 陈旧（age 用 observed_at）—');
{
  const { st, clock } = mk();
  st.observe({ source: 'motion', observedAt: clock.t, status: 'success', sample: { acc_x_g: 0.1 } });
  let s = st.get('motion');
  ok(s.status === 'success' && s.age_ms === 0, '刚观测 → success / age 0', s.status);
  clock.t += 2500;
  s = st.get('motion');
  ok(s.status === 'stale' && s.age_ms === 2500, '超阈值 → stale / age 2500', `${s.status}/${s.age_ms}`);
}

console.log('\n— ③ 补传旧数据：按原观测时间算年龄（不冒充新鲜）—');
{
  const { st, clock } = mk();
  // 观测时间在 120 秒前，接收时间就是现在
  st.observe({ source: 'position', observedAt: clock.t - 120000, receivedAt: clock.t, status: 'success', sample: { lat: 1, lon: 2 } });
  const s = st.get('position');
  ok(s.age_ms === 120000, '★ age 用 observed_at（120000ms）而非到达时间', String(s.age_ms));
  ok(s.status === 'stale', '补传旧数据 → stale（不冒充刚采）', s.status);
  ok(s.received_at === clock.t && s.observed_at === clock.t - 120000, '同时保留观测时间与接收时间');
}

console.log('\n— ④ no_fix ≠ 设备故障；保留上次有效位置 —');
{
  const { st, clock } = mk();
  st.observe({ source: 'position', observedAt: clock.t - 10000, status: 'success', sample: { lat: 10, lon: 20 } });
  clock.t += 100;
  st.observe({ source: 'position', observedAt: clock.t, status: 'no_fix', sample: null });
  const s = st.get('position');
  ok(s.status === 'no_fix', '★ 本次无有效解 → no_fix（不是 failed）', s.status);
  ok(s.sample == null, 'no_fix 时当前样本为空（不补造位置）');
  ok(s.last_fix && s.last_fix.sample && s.last_fix.sample.lat === 10, '★ 保留上次有效位置 last_fix', s.last_fix && s.last_fix.sample.lat);
  ok(s.last_fix.observed_at === 990000, 'last_fix 带原观测时间（990000）', String(s.last_fix.observed_at));
}

console.log('\n— ⑤ 失败态 与 从失败回到成功 —');
{
  const { st, clock } = mk();
  st.observe({ source: 'network', observedAt: clock.t, status: 'failed', sample: null });
  ok(st.get('network').status === 'failed', '尝试失败 → failed');
  clock.t += 10;
  st.observe({ source: 'network', observedAt: clock.t, status: 'success', sample: { rssi: -40 } });
  ok(st.get('network').status === 'success', '恢复成功 → success');
}

console.log('\n— ⑥ 无证据不补造：无 success 时位置为空 —');
{
  const { st } = mk();
  st.observe({ source: 'position', observedAt: 999000, status: 'failed', sample: null });
  const s = st.get('position');
  ok(s.sample == null && s.last_fix == null, '★ 从未成功 → 无 sample / 无 last_fix（不造坐标）');
}

console.log('\n— ⑦ 非法输入 —');
{
  const { st } = mk();
  ok(st.observe({ source: 'gnss_x', observedAt: 1, status: 'success' }).ok === false, '未知来源被拒');
  ok(st.observe({ source: 'motion', observedAt: 1, status: 'weird' }).ok === false, '非法状态被拒');
}

console.log('\n— ⑧ 原始观测落盘可回读 —');
{
  const f = path.join(TMP, 'obs.ndjson');
  const { st } = mk({ recordsFile: f });
  st.observe({ source: 'motion', observedAt: 5, status: 'success', sample: { a: 1 } });
  st.observe({ source: 'network', observedAt: 6, status: 'success', sample: { rssi: -50 } });
  const lines = fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
  ok(lines.length === 2 && lines[0].observed_at === 5 && lines[1].source === 'network', '原始观测逐条落盘（含观测时间）');
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
