#!/usr/bin/env node
/**
 * 第 11 周：交互上下文引擎（纯单元，不起服务、不出网）
 *
 * 锁死当堂验证：
 *   · 摄像头遮挡不被解释为危险（全输出不得含「危险/安全」）；
 *   · 陈旧坐标不被包装成当前位置（必须标「不是当前位置」）；
 *   · 模型推断(derived) 与观测(observed) 明确区分，且带规则版本；
 *   · 冲突/缺失输入产生待确认（pending），全新鲜则无 pending。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };

let lib; try { lib = require('../lib/context-engine.js'); } catch (e) { console.error('\n✗ 无法加载 lib/context-engine.js：' + e.message + '\n'); process.exit(1); }
const { createContextEngine } = lib;
const NOW = 1_800_000_000_000;
const mk = (over = {}) => createContextEngine(Object.assign({ now: () => NOW, ruleVersion: 'ctx-rules-v1' }, over));
const src = (source, status, age, sample, lastFix) => ({ source, status, observed_at: age == null ? null : NOW - age, received_at: NOW - (age || 0), age_ms: age, sample: sample || null, last_fix: lastFix || null });

console.log('\n— ① 全新鲜 + 静止：无待确认 —');
{
  const ctx = mk().buildContext({
    sources: [src('motion', 'success', 100, { acc_x_g: 0.02, acc_y_g: 0.01, acc_z_g: 0.99 }), src('network', 'success', 100, { rssi: -40, transport: 'serial' }), src('position', 'success', 1000, { lat: 31.2, lon: 121.4, label: 'x' })],
    camera: 'ok',
  });
  ok(ctx.rule_version === 'ctx-rules-v1', '带规则版本', ctx.rule_version);
  ok(ctx.derived.motion === 'still', '小加速度 → 静止', ctx.derived.motion);
  ok(ctx.derived.position === 'current', '新鲜位置 → current', ctx.derived.position);
  ok(ctx.derived.network === 'online', '新鲜网络 → online');
  ok(Array.isArray(ctx.pending) && ctx.pending.length === 0, '全新鲜无待确认', String(ctx.pending.length));
  ok(ctx.observations.length === 3, '原始观测层含 3 来源', String(ctx.observations.length));
}

console.log('\n— ② 移动判定（单条加速度规则，标 derived）—');
{
  const ctx = mk().buildContext({ sources: [src('motion', 'success', 100, { acc_x_g: 1.5, acc_y_g: 0.5, acc_z_g: 0.5 })], camera: 'unknown' });
  ok(ctx.derived.motion === 'moving', '大水平加速度 → 移动', ctx.derived.motion);
  const f = ctx.known_facts.find((k) => k.source === 'motion');
  ok(f && f.kind === 'derived', '运动事实标为 derived');
}

console.log('\n— ③ 陈旧坐标：不包装成当前位置 —');
{
  const ctx = mk().buildContext({ sources: [src('position', 'success', 120000, { lat: 31.2, lon: 121.4 })], camera: 'unknown' });
  ok(ctx.derived.position === 'stale', '超窗位置 → stale', ctx.derived.position);
  const all = JSON.stringify(ctx.known_facts);
  ok(!/当前位置：/.test(all), '★ 不出现「当前位置：」');
  ok(/不是当前位置|非当前/.test(all), '★ 标注「不是当前位置」', all.slice(0, 120));
  ok(ctx.pending.some((p) => p.needs === 'position'), '产生位置待确认');
}

console.log('\n— ④ no_fix 保留上次有效位置 —');
{
  const ctx = mk().buildContext({ sources: [src('position', 'no_fix', null, null, { observed_at: NOW - 50000, sample: { lat: 30.1, lon: 120.1 } })], camera: 'unknown' });
  ok(ctx.derived.position === 'no_fix', 'no_fix 独立状态', ctx.derived.position);
  const all = JSON.stringify(ctx.known_facts);
  ok(/上次有效位置/.test(all), '提及上次有效位置');
  ok(/不是当前位置|非当前/.test(all), '仍明确非当前');
}

console.log('\n— ⑤ 摄像头遮挡：不解释为危险 —');
{
  const ctx = mk().buildContext({ sources: [src('network', 'success', 100, { rssi: -50 })], camera: 'blocked' });
  ok(ctx.derived.camera === 'blocked', 'camera=blocked', ctx.derived.camera);
  const all = JSON.stringify(ctx);
  ok(!/危险/.test(all), '★ 全文无「危险」');
  ok(!/安全/.test(all), '★ 全文无「安全」');
  ok(ctx.pending.some((p) => p.needs === 'camera'), '产生重拍询问');
}

console.log('\n— ⑥ 缺失来源 → pending；移动+旧位置 → 冲突 —');
{
  const ctx = mk().buildContext({ sources: [src('motion', 'success', 100, { acc_x_g: 1.5, acc_y_g: 0.5, acc_z_g: 0.5 }), src('position', 'success', 120000, { lat: 1, lon: 2 })], camera: 'unknown' });
  ok(ctx.derived.motion === 'moving' && ctx.derived.position === 'stale', 'moving + stale');
  ok(ctx.conflicts.some((c) => c.type === 'moving_with_stale_position'), '★ 检出「移动但位置陈旧」冲突', JSON.stringify(ctx.conflicts));
  const ctx2 = mk().buildContext({ sources: [src('position', 'not_attempted', null)], camera: 'unknown' });
  ok(ctx2.derived.position === 'missing', '未尝试 → missing', ctx2.derived.position);
  ok(ctx2.pending.some((p) => p.needs === 'position'), '缺失位置产生待确认');
}

console.log('\n— ⑦ observed 与 derived 区分 + 规则版本 —');
{
  const ctx = mk().buildContext({ sources: [src('motion', 'success', 100, { acc_x_g: 0.02 }), src('network', 'success', 100, { rssi: -40 })], camera: 'ok' });
  const kinds = new Set(ctx.known_facts.map((k) => k.kind));
  ok(kinds.has('derived'), '有 derived 事实');
  ok([...kinds].every((k) => k === 'derived' || k === 'observed'), 'kind 仅 observed/derived');
  ok(ctx.known_facts.every((k) => k.rule_version === 'ctx-rules-v1'), '每条事实带规则版本');
  ok(ctx.generated_at === NOW, 'generated_at 用注入时间');
}

console.info(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
