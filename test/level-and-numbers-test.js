#!/usr/bin/env node
/** lib/level-and-numbers.js 单测（从 server.js 抽出的纯函数，行为必须一致） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/level-and-numbers.js'); } catch (e) { console.error('\n✗ 无法加载：' + e.message + '\n'); process.exit(1); }
const { finishLevelAcc, buildAllowedNumbers } = lib;

console.log('\n— ① finishLevelAcc：空累加器 —');
{
  const r = finishLevelAcc({ n: 0 });
  ok(r.peak === 0 && r.rms === 0 && r.silent_hint === null && r.zero_ratio === null, '无样本时给默认字段', JSON.stringify(r));
}
console.log('\n— ② finishLevelAcc：正常样本 —');
{
  const r = finishLevelAcc({ n: 4, peak: 16384, sum: 4 * 16384 * 16384, zeros: 0 });
  ok(r.peak === 16384, 'peak 原样');
  ok(r.peak_dbfs === -6, '峰值 -6 dBFS', String(r.peak_dbfs));
  ok(r.rms === 16384 && r.rms_dbfs === -6, 'rms 与 dBFS', String(r.rms_dbfs));
  ok(r.zero_ratio === 0, '零值比例 0');
  ok(r.silent_hint === false, '非静音');
}
console.log('\n— ③ finishLevelAcc：静音判定与零值比例 —');
{
  const r = finishLevelAcc({ n: 4, peak: 100, sum: 4 * 10000, zeros: 2 });
  ok(r.silent_hint === true, '峰值 < 328 → 静音提示');
  ok(r.zero_ratio === 0.5, '零值比例 0.5', String(r.zero_ratio));
}
console.log('\n— ④ buildAllowedNumbers：证据 + 模板 —');
{
  const collect = (ev, out, key) => { if (ev && typeof ev === 'object') { for (const [k, v] of Object.entries(ev)) { if (typeof v === 'number') out.push({ v, key: k }); else if (typeof v === 'object') collect(v, out, k); } } };
  const allowed = buildAllowedNumbers({ temp_c: 26.53, age_ms: 1234 }, ['当前温度 26.5 度'], collect);
  ok(allowed.includes(26.53), '证据原值');
  ok(allowed.includes(27), '四舍五入值');
  ok(allowed.includes(26.5), '一位小数');
  ok(allowed.includes(1) && allowed.includes(1.2), 'age_ms 换算成秒');
  ok(allowed.includes(26.5), '模板文本中的数字也纳入');
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
