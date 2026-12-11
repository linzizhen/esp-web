#!/usr/bin/env node
/** public/lib/chart-pure.js 单测（前端纯函数，Node 直接 require） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../public/lib/chart-pure.js'); } catch (e) { console.error('\n✗ 无法加载 public/lib/chart-pure.js：' + e.message + '\n'); process.exit(1); }
const { smooth, lowerBoundByTime } = lib;

console.log('\n— ① smooth：滑动平均 —');
{
  ok(JSON.stringify(smooth([1, 1, 1, 1], 2)) === JSON.stringify([1, 1, 1, 1]), '常数序列保持不变');
  const r = smooth([1, 2, 3, 4], 2);
  ok(Math.abs(r[0] - 1) < 1e-9 && Math.abs(r[1] - 1.5) < 1e-9, '窗口 2：前两项 1 / 1.5', JSON.stringify(r));
  ok(Math.abs(r[2] - 2.5) < 1e-9 && Math.abs(r[3] - 3.5) < 1e-9, '后续项为相邻均值');
  ok(smooth([], 3).length === 0, '空数组');
  ok(smooth([5], 3)[0] === 5, '单元素');
  const big = smooth(Array.from({ length: 10000 }, (_, i) => i), 10);
  ok(big.length === 10000, '大数据量不改变长度');
}

console.log('\n— ② lowerBoundByTime：二分查找 —');
{
  const pts = [{ t: 10 }, { t: 20 }, { t: 30 }, { t: 40 }];
  ok(lowerBoundByTime(pts, 0) === 0, '目标更早 → 0');
  ok(lowerBoundByTime(pts, 10) === 0, '正好等于首项 → 0');
  ok(lowerBoundByTime(pts, 25) === 2, '25 落在 20 与 30 之间 → 2');
  ok(lowerBoundByTime(pts, 40) === 3, '等于末项 → 末项下标');
  ok(lowerBoundByTime(pts, 99) === 4, '超出范围 → length');
  ok(lowerBoundByTime([], 5) === 0, '空数组 → 0');
}

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
