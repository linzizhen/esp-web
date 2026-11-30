#!/usr/bin/env node
/** 第 16 周：指标计算器单测（仅验证公式；夹具明确标注 synthetic，非真人数据） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../scripts/week16-metrics.js'); } catch (e) { console.error('\n✗ 无法加载 scripts/week16-metrics.js：' + e.message + '\n'); process.exit(1); }
const { compute, template } = lib;
console.log('\n— ① 模板：0 样本 → 不可计算 —');
{
  const t = template();
  ok(t.study.participants === 0 && t.attempts.length === 0, '模板无参与者、无尝试（不补造）');
  const r = compute(t);
  ok(r.status === 'NO_SAMPLE' && /不得外推/.test(r.note), '★ 0 样本明确不可计算/不外推');
}
console.log('\n— ② 指标公式（合成夹具，仅验证公式）—');
{
  const rec = {
    study: { label: 'synthetic-formula-check', participants: 2, consent: 'synthetic' },
    attempts: [
      { participant: 'P1', task: 'T1', success: true, seconds: 10, understood: true, false_trigger: false, recovered: null },
      { participant: 'P2', task: 'T1', success: false, seconds: 20, understood: false, false_trigger: true, recovered: false },
      { participant: 'P1', task: 'T2', success: true, seconds: 8, understood: true, false_trigger: false, recovered: null },
    ],
  };
  const r = compute(rec);
  ok(r.status === 'OK' && r.sample.participants === 2 && r.sample.attempts === 3, '样本统计正确');
  ok(r.metrics.completion_rate === 0.667, '完成率 2/3', String(r.metrics.completion_rate));
  ok(r.metrics.understanding_rate === 0.667, '理解率 2/3');
  ok(r.metrics.false_trigger_rate === 0.333, '误触发率 1/3');
  ok(r.metrics.recovery_success_rate === 0, '恢复成功率 0/1', String(r.metrics.recovery_success_rate));
  ok(r.metrics.failures_retained === 1, '★ 保留失败尝试');
  ok(r.metrics.wait_seconds_median === 10, '等待中位数 10s', String(r.metrics.wait_seconds_median));
  ok(Array.isArray(r.caveats) && /不外推|儿童/.test(r.caveats.join(' ')), '附小样本/外推限制');
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
