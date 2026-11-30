#!/usr/bin/env node
/**
 * 第 9 周：视觉事件触发的主动询问（状态机单元测试，不起服务、不出网）
 *
 * 锁死课程当堂验证：
 *   · 画面不可用/可疑时主动询问，且同一 inference 只问一次；
 *   · 用户「不用」后有冷却，冷却内不再打扰；
 *   · 用户「重拍」→ confirmed（无冷却，可继续）；
 *   · 超时 → timeout（视同忽略但不记为拒绝）；
 *   · 人工纠正「其实可用」→ 解除询问。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => {
  if (c) { pass++; console.log('  ✓', m + (extra ? '  -> ' + extra : '')); }
  else { fail++; console.error('  ✗', m + (extra ? '  -> ' + extra : '')); }
};
const TMP = path.join(os.tmpdir(), `vision-ask-test-${process.pid}`);
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

let lib;
try { lib = require('../lib/vision-ask.js'); }
catch (e) { console.error('\n✗ 无法加载 lib/vision-ask.js：' + e.message + '\n'); process.exit(1); }
const { createVisionAsk, shouldAsk } = lib;

const unusable = (id) => ({ inference_id: id, shot_id: 'shot-' + id, usability: 'blocked', usability_reason: '全黑', outcome: 'blocked' });
const usable = (id) => ({ inference_id: id, shot_id: 'shot-' + id, usability: 'usable', usability_reason: 'ok', outcome: 'cloud_disabled' });

function mk(opts = {}) {
  const clock = { t: 1000 };
  const vi = createVisionAsk(Object.assign({
    now: () => clock.t,
    cooldownMs: 60000,
    timeoutMs: 30000,
    genId: (t) => 'ask-' + t,
    recordsFile: path.join(TMP, `a-${Math.random().toString(16).slice(2)}.ndjson`),
  }, opts));
  return { vi, clock };
}

console.log('\n— ① 触发条件 —');
{
  ok(shouldAsk(unusable('u1')) === true, '不可用画面 → 应询问');
  ok(shouldAsk(usable('u2')) === false, '可用画面 → 不询问');
  ok(shouldAsk({ usability: 'usable', outcome: 'low_score' }) === true, '低分 outcome → 询问');
  ok(shouldAsk({ usability: 'unknown', outcome: 'metrics_unavailable' }) === false, '指标不可用不算「画面不可用」→ 不问');
}

console.log('\n— ② 创建询问：绑定 shot/inference —');
{
  const { vi } = mk();
  const r = vi.maybeCreate(unusable('i1'));
  ok(r.ask && r.ask.state === 'pending', '不可用 → 生成 pending 询问', r.reason);
  ok(r.ask.inference_id === 'i1' && r.ask.shot_id === 'shot-i1', '★ 询问绑定 inference / shot');
  ok(vi.current() && vi.current().ask_id === r.ask.ask_id, 'current() 返回该 pending');
  const r2 = vi.maybeCreate(usable('i2'));
  ok(r2.ask === null && r2.reason === 'not_unusable', '可用画面不产生询问');
}

console.log('\n— ③ 去重：同一 inference 只问一次 —');
{
  const { vi } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  const b = vi.maybeCreate(unusable('i1'));
  ok(b.ask && b.ask.ask_id === a.ask_id, '同一 inference 复用同一条询问');
  ok(vi.list().length === 1, '不会重复入账', String(vi.list().length));
}

console.log('\n— ④ 有 pending 时新的不可用：沿用、不叠加 —');
{
  const { vi } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  const b = vi.maybeCreate(unusable('i2'));
  ok(b.ask && b.ask.ask_id === a.ask_id && b.reason === 'pending_other', '沿用已有 pending');
  ok(vi.list().length === 1, '仍只有一条询问');
}

console.log('\n— ⑤ 忽略 → 冷却，冷却内不再打扰 —');
{
  const { vi, clock } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  const resp = vi.respond(a.ask_id, 'ignore', 'ui');
  ok(resp.ok && resp.ask.state === 'ignored', '忽略 → ignored');
  ok(vi.current() === null, '不再有 pending');
  ok(vi.cooldown().active === true, '进入冷却');
  const during = vi.maybeCreate(unusable('i2'));
  ok(during.ask === null && during.reason === 'cooldown', '★ 冷却内新的不可用不再询问', during.reason);
  clock.t += 60001;
  const after = vi.maybeCreate(unusable('i3'));
  ok(after.ask && after.ask.state === 'pending', '冷却到期后可再次询问');
}

console.log('\n— ⑥ 确认重拍 → confirmed，无冷却 —');
{
  const { vi } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  const resp = vi.respond(a.ask_id, 'confirm', 'button');
  ok(resp.ok && resp.ask.state === 'confirmed', '确认 → confirmed');
  ok(vi.cooldown().active === false, '确认不进入冷却');
  const n = vi.maybeCreate(unusable('i2'));
  ok(n.ask && n.ask.state === 'pending', '确认后可立刻处理新的不可用');
}

console.log('\n— ⑦ 超时 → timeout + 冷却，但不记为拒绝 —');
{
  const { vi, clock } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  clock.t += 30001;
  vi.sweep();
  const got = vi.list().find((x) => x.ask_id === a.ask_id);
  ok(got.state === 'timeout', '超时 → timeout', got.state);
  ok(vi.cooldown().active === true, '超时也进入冷却（不反复打扰）');
  const again = vi.maybeCreate(unusable('i2'));
  ok(again.ask === null && again.reason === 'cooldown', '超时后冷却内不再问');
}

console.log('\n— ⑧ 人工纠正 → 解除询问 —');
{
  const { vi } = mk();
  const a = vi.maybeCreate(unusable('i1')).ask;
  const r = vi.resolveByCorrection('i1');
  ok(r.resolved === true, '纠正解除对应询问');
  ok(vi.current() === null, '不再有 pending');
  const other = vi.maybeCreate(unusable('i2'));
  ok(other.ask && other.ask.state === 'pending', '解除后可处理其它不可用');
}

console.log('\n— ⑨ 关闭开关 / 非法决策 —');
{
  const { vi } = mk({ enabled: false });
  const r = vi.maybeCreate(unusable('i1'));
  ok(r.ask === null && r.reason === 'disabled', '关闭时不询问');
  const { vi: v2 } = mk();
  const a = v2.maybeCreate(unusable('i1')).ask;
  const bad = v2.respond(a.ask_id, 'whatever', 'ui');
  ok(bad.ok === false && bad.error === 'bad_decision', '非法决策被拒');
  const nf = v2.respond('ask-不存在', 'confirm', 'ui');
  ok(nf.ok === false && nf.error === 'not_found', '不存在的 ask → not_found');
}

console.log('\n— ⑪ 低分触发的询问原因写「把握低」，不出现矛盾文案 —');
{
  const { vi } = mk();
  const r = vi.maybeCreate({ inference_id: 'low1', shot_id: 's1', usability: 'usable', usability_reason: '画面可用', outcome: 'low_score' });
  ok(r.ask && /把握/.test(r.ask.reason), 'low_score 询问原因含「把握」', r.ask && r.ask.reason);
  ok(r.ask && !/画面可用/.test(r.ask.reason), '不出现矛盾的「画面可用」');
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
