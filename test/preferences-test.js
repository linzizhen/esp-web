#!/usr/bin/env node
/**
 * 第 12 周：偏好引擎（纯单元，不起服务、不出网）
 *
 * 锁死当堂验证：
 *   · 五类反馈（confirm/correct/ignore/later/restore_default）规则；
 *   · 同事件重放第二次被抑制（重复提醒次数 2 → 1）；
 *   · snooze 到期后恢复；静默可查看、可清除（恢复默认）；
 *   · 配置版本化 + 回退到上一版本。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
let pass = 0, fail = 0;
const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
const TMP = path.join(os.tmpdir(), `prefs-${process.pid}`); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });

let lib; try { lib = require('../lib/preferences.js'); } catch (e) { console.error('\n✗ 无法加载 lib/preferences.js：' + e.message + '\n'); process.exit(1); }
const { createPreferences } = lib;
function mk(over = {}) { const clk = { t: 1_800_000_000_000 }; const p = createPreferences(Object.assign({ now: () => clk.t, recordsFile: path.join(TMP, 'v-' + Math.random().toString(16).slice(2) + '.ndjson') }, over)); return { p, clk }; }

console.log('\n— ① 初始默认 —');
{
  const { p } = mk();
  ok(p.getState().version === 0, '初始版本 0');
  ok(Object.keys(p.getState().prefs.muted).length === 0, '初始无静默');
  ok(p.isSuppressed('eva') === false, '初始不静默');
}

console.log('\n— ② ignore/confirm/correct：静默至重置 —');
{
  const { p } = mk();
  const r = p.applyFeedback({ eventKey: 'vision_ask:blocked', decision: 'ignore' });
  ok(r.ok && r.version === 1, 'ignore 生成版本 1', String(r.version));
  ok(p.isSuppressed('vision_ask:blocked') === true, 'ignore 后同事件被静默');
  const { p: p2 } = mk();
  p2.applyFeedback({ eventKey: 'k', decision: 'confirm' });
  ok(p2.isSuppressed('k') === true, 'confirm 静默');
  const { p: p3 } = mk();
  p3.applyFeedback({ eventKey: 'k', decision: 'correct' });
  ok(p3.isSuppressed('k') === true, 'correct 静默');
}

console.log('\n— ③ 同事件重放：重复提醒次数 2 → 1 —');
{
  const { p } = mk();
  const simulate = () => { let shown = 0, suppressed = 0; for (let i = 0; i < 2; i++) { if (p.isSuppressed('e1')) suppressed++; else shown++; } return { shown, suppressed }; };
  const before = simulate();               // 未设偏好：两次都展示
  ok(before.shown === 2 && before.suppressed === 0, '偏好前：2 次都提醒', JSON.stringify(before));
  p.applyFeedback({ eventKey: 'e1', decision: 'ignore' });
  const after = simulate();                 // 设偏好后：两次都被抑制
  ok(after.shown === 0 && after.suppressed === 2, '偏好后：同事件重放不重复提醒', JSON.stringify(after));
}

console.log('\n— ④ later：snooze 到期恢复 —');
{
  const { p, clk } = mk();
  p.applyFeedback({ eventKey: 'e', decision: 'later', ttlMs: 1000 });
  ok(p.isSuppressed('e') === true, 'snooze 期内静默');
  clk.t += 1500;
  ok(p.isSuppressed('e') === false, 'snooze 到期后恢复提醒');
}

console.log('\n— ⑤ 恢复默认 & 回退 —');
{
  const { p } = mk();
  p.applyFeedback({ eventKey: 'e', decision: 'ignore' });   // v1 静默
  const vMute = p.getState().version;
  p.reset();                                               // v2 默认
  ok(p.isSuppressed('e') === false, '恢复默认后不再静默');
  ok(p.getState().prefs.muted && Object.keys(p.getState().prefs.muted).length === 0, '恢复默认清空偏好');
  const rb = p.rollback(vMute);                            // 回退到 v1
  ok(rb.ok && p.isSuppressed('e') === true, '回退到旧版本 → 静默恢复', rb.version);
  ok(p.getState().versions.some((v) => v.action === 'rollback'), '回退也记录为新版本');
}

console.log('\n— ⑥ 非法输入 —');
{
  const { p } = mk();
  ok(p.applyFeedback({ eventKey: 'x', decision: 'weird' }).ok === false, '非法决策被拒');
  ok(p.applyFeedback({ decision: 'ignore' }).ok === false, '缺 eventKey 被拒');
  ok(p.rollback(999).ok === false, '回退到不存在版本被拒');
}

console.log('\n— ⑦ 持久化重载 —');
{
  const f = path.join(TMP, 'persist.ndjson');
  const { p } = mk({ recordsFile: f });
  p.applyFeedback({ eventKey: 'e', decision: 'ignore' });
  const p2 = createPreferences({ now: () => Date.now(), recordsFile: f });
  ok(p2.isSuppressed('e') === true, '重载后仍记住静默');
  ok(p2.getState().versions.length >= 1, '重载后版本保留', String(p2.getState().versions.length));
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
