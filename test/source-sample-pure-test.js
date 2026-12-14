#!/usr/bin/env node
/** public/lib/source-sample-pure.js 单测 */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../public/lib/source-sample-pure.js'); } catch (e) { console.error('\n✗ 无法加载 public/lib/source-sample-pure.js：' + e.message + '\n'); process.exit(1); }
const { srcSample } = lib;

console.log('\n— ① 缺失数据 —');
{
  ok(srcSample('motion', null) === '—', 'null 来源 → 占位符');
  ok(srcSample('motion', {}) === '—', '无 sample → 占位符');
  ok(srcSample('motion', { sample: null }) === '—', 'sample 为 null → 占位符');
}
console.log('\n— ② 各来源格式化 —');
{
  const m = srcSample('motion', { sample: { acc_x_g: 0.1, acc_y_g: -0.2, acc_z_g: 0.98 } });
  ok(m === 'acc (0.1, -0.2, 0.98) g', 'motion 三轴', m);
  const mBad = srcSample('motion', { sample: { acc_x_g: null } });
  ok(mBad.includes('?'), '缺字段用 ? 占位', mBad);
  const n = srcSample('network', { sample: { rssi: -45, transport: 'serial' } });
  ok(n === 'rssi -45 dBm · serial', 'network rssi/transport', n);
  const nMiss = srcSample('network', { sample: {} });
  ok(nMiss === 'rssi — dBm · —', 'network 缺字段用破折号', nMiss);
  const p = srcSample('position', { sample: { lat: 31.2, lon: 121.4, label: '操场' } });
  ok(p === 'lat 31.2, lon 121.4 · 操场', 'position 带标签', p);
  const pNoLabel = srcSample('position', { sample: { lat: 31.2, lon: 121.4 } });
  ok(pNoLabel === 'lat 31.2, lon 121.4', 'position 无标签不加分隔符', pNoLabel);
}
console.log('\n— ③ 未知来源回退为 JSON —');
{
  const r = srcSample('other', { sample: { a: 1 } });
  ok(r === '{"a":1}', '未知来源 JSON.stringify', r);
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
