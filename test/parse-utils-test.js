#!/usr/bin/env node
/** lib/parse-utils.js 单测（从 server.js 抽出的纯函数，行为必须与原来一致） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/parse-utils.js'); } catch (e) { console.error('\n✗ 无法加载 lib/parse-utils.js：' + e.message + '\n'); process.exit(1); }
const { tryKeyValue, jpegSize } = lib;

console.log('\n— ① tryKeyValue：正常解析 —');
{
  const r = tryKeyValue('temp_c: 26.5 hum=40 acc_x:1.2');
  ok(r && r.temp_c === 26.5, 'temp_c 解析', JSON.stringify(r));
  ok(r && r.hum === 40 && r.acc_x === 1.2, 'hum/acc_x 解析');
}
console.log('\n— ② tryKeyValue：排除时间戳与不完整数字 —');
{
  ok(tryKeyValue('ts 12:34:56') === null, '时间戳不被当成传感器值', JSON.stringify(tryKeyValue('ts 12:34:56')));
  const r = tryKeyValue('seq: 1234 temp: 25');
  ok(r && r.seq === 1234 && r.temp === 25, '完整数字正常解析', JSON.stringify(r));
  ok(tryKeyValue('no numbers here') === null, '无数字返回 null');
  ok(tryKeyValue('x: 1e3') && tryKeyValue('x: 1e3').x === 1000, '支持科学计数法');
}
console.log('\n— ③ jpegSize：真实 JPEG（fixture）—');
{
  const fs = require('node:fs'); const path = require('node:path');
  const f = path.join(__dirname, '.fixture-noise.jpg');
  const buf = fs.readFileSync(f);
  const s = jpegSize(buf);
  ok(s && s.w > 0 && s.h > 0, '从真实 JPEG 读出宽高', JSON.stringify(s));
  // 与 Python/Pillow 独立读出的结果对齐，避免「自己解析自己验证」
  ok(s.w === 64 && s.h === 64, '尺寸与夹具真实尺寸一致 64x64', JSON.stringify(s));
}
console.log('\n— ④ jpegSize：非法输入返回 null —');
{
  ok(jpegSize(Buffer.from('not a jpeg at all, definitely long enough to scan')) === null, '非 JPEG → null');
  ok(jpegSize(Buffer.alloc(4)) === null, '过短缓冲 → null');
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
