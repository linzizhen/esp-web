#!/usr/bin/env node
/** public/lib/fmt-pure.js 单测 */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../public/lib/fmt-pure.js'); } catch (e) { console.error('\n✗ 无法加载 public/lib/fmt-pure.js：' + e.message + '\n'); process.exit(1); }
const { escHtml, fmtClock, fmtNum, fmtAxis, agoText } = lib;

console.log('\n— ① escHtml —');
{
  ok(escHtml('<b>&"x"</b>') === '&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;', '转义四类字符', escHtml('<b>&"x"</b>'));
  ok(escHtml(null) === 'null', 'null 也安全');
  ok(escHtml("'单引号'") === "'单引号'", '单引号不转义（与原实现一致）');
}
console.log('\n— ② fmtClock —');
{
  ok(fmtClock(0) === '', '0/空值 → 空串');
  const d = new Date(2026, 0, 2, 3, 4, 5, 6);
  ok(fmtClock(d.getTime()) === '03:04:05.006', 'HH:MM:SS.mmm 补零', fmtClock(d.getTime()));
}
console.log('\n— ③ fmtNum —');
{
  ok(fmtNum(3) === '3', '整数原样');
  ok(fmtNum(3.14159) === '3.14', '小于 10 保留两位');
  ok(fmtNum(42.55) === '42.5', '10~100 保留一位', fmtNum(42.55));
  ok(fmtNum(1234.5) === '1235', '>=100 取整', fmtNum(1234.5));
  ok(/e\+?5/.test(fmtNum(123456)) || /e/.test(fmtNum(123456)), '超大值用指数', fmtNum(123456));
  ok(fmtNum(0.0001).includes('e'), '极小值用指数');
  ok(fmtNum('abc') === 'abc' && fmtNum(NaN) === 'NaN', '非数字原样转字符串');
}
console.log('\n— ④ fmtAxis —');
{
  ok(fmtAxis(1.2345, 100) === '1', '跨度大 → 整数', fmtAxis(1.2345, 100));
  ok(fmtAxis(1.2345, 1) === '1.2', '跨度 1 → 一位', fmtAxis(1.2345, 1));
  ok(fmtAxis(-0.00001, 0.001) === '0.0000', '负数接近 0 时不显示 -0', fmtAxis(-0.00001, 0.001));
  ok(fmtAxis(-1e-9, 1e-9) === '0.0000', '微小负值规整为 0.0000', fmtAxis(-1e-9, 1e-9));
  ok(fmtAxis(NaN, 1) === '', '非数字 → 空串');
}
console.log('\n— ⑤ agoText（注入 now，便于测试）—');
{
  const now = 1_800_000_000_000;
  ok(agoText(now - 5000, now) === '刚刚', '5 秒前 → 刚刚');
  ok(agoText(now - 5 * 60000, now) === '5 分钟前', '5 分钟前');
  ok(agoText(now - 3 * 3600000, now) === '3 小时前', '3 小时前');
  ok(agoText(now - 2 * 86400000, now) === '2 天前', '2 天前');
  ok(agoText(now + 10000, now) === '', '未来时间 → 空串');
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
