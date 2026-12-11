#!/usr/bin/env node
/** public/lib/ui-pure.js 单测（前端纯函数，Node 直接 require） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../public/lib/ui-pure.js'); } catch (e) { console.error('\n✗ 无法加载 public/lib/ui-pure.js：' + e.message + '\n'); process.exit(1); }
const { camErrorText, voiceMicVerdict } = lib;

console.log('\n— ① camErrorText：已知 errno 翻译 —');
{
  const s = camErrorText('cam_init: 0x105');
  ok(/ESP_ERR_NOT_FOUND/.test(s) && /sensor 没有应答/.test(s), '0x105 翻译成可读原因', s);
  ok(/ESP_ERR_NOT_SUPPORTED/.test(camErrorText('0x106')), '0x106 可读');
}
console.log('\n— ② camErrorText：边界输入 —');
{
  ok(camErrorText('') === '', '空字符串原样');
  ok(camErrorText(null) === '', 'null → 空');
  ok(camErrorText('timeout') === 'timeout', '无 errno 原样返回');
  ok(camErrorText('0x999') === '0x999', '未知 errno 原样返回');
}
console.log('\n— ③ voiceMicVerdict：有/无麦克风 —');
{
  const has = voiceMicVerdict([{ kind: 'audioinput' }, { kind: 'audiooutput' }, { kind: 'audioinput' }]);
  ok(has.ok === true && has.count === 2, '两个输入设备 → ok, count=2', JSON.stringify(has));
  const none = voiceMicVerdict([{ kind: 'audiooutput' }]);
  ok(none.ok === false && none.error === 'no_input_device', '无输入 → 不可用', none.error);
  ok(/麦克风/.test(none.reason) && /文字输入/.test(none.reason), '给出可操作建议');
  const bad = voiceMicVerdict(null);
  ok(bad.ok === false, '非数组输入安全处理');
  const weird = voiceMicVerdict([null, undefined, { kind: 'audioinput' }]);
  ok(weird.ok === true && weird.count === 1, '忽略无效项');
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
