#!/usr/bin/env node
/** lib/wav.js 单测（从 server.js 抽出的纯解析，行为必须一致） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/wav.js'); } catch (e) { console.error('\n✗ 无法加载 lib/wav.js：' + e.message + '\n'); process.exit(1); }
const { parseWavHeader, buildWav } = lib;

console.log('\n— ① 非法输入 —');
{
  ok(parseWavHeader(null).error === 'too_short', 'null → too_short');
  ok(parseWavHeader(Buffer.alloc(8)).error === 'too_short', '过短 → too_short');
  const b = Buffer.alloc(12); b.write('RIFX', 0, 'latin1'); b.write('WAVE', 8, 'latin1');
  ok(parseWavHeader(b).error === 'not_riff', '非 RIFF → not_riff');
  const b2 = Buffer.alloc(12); b2.write('RIFF', 0, 'latin1'); b2.write('AVI ', 8, 'latin1');
  ok(parseWavHeader(b2).error === 'not_wave', '非 WAVE → not_wave');
}
console.log('\n— ② 合法 WAV：字段与时长 —');
{
  const wav = buildWav({ sampleRate: 16000, channels: 1, bits: 16, dataBytes: 32000 });
  const r = parseWavHeader(wav);
  ok(r.ok === true, '解析成功');
  ok(r.format === 1 && r.channels === 1 && r.sample_rate === 16000 && r.bits === 16, 'fmt 字段正确', JSON.stringify({ f: r.format, c: r.channels, sr: r.sample_rate, b: r.bits }));
  ok(r.data_offset === 44 && r.data_bytes === 32000, 'data 偏移与长度');
  ok(r.duration_ms === 1000, '时长 1000ms（32000B / 32000Bps）', String(r.duration_ms));
}
console.log('\n— ③ 只拿到头部字节：用 readAt 补读 —');
{
  const full = buildWav({ dataBytes: 16000 });
  const head = full.subarray(0, 20);            // 只有 20 字节
  const readAt = (from, len) => full.subarray(from, from + len);
  const r = parseWavHeader(head, full.length, readAt);
  ok(r.ok && r.sample_rate === 16000, '通过 readAt 补读出 fmt', String(r.sample_rate));
  ok(r.data_bytes === 16000, 'data 长度正确');
}
console.log('\n— ④ readAt 失败时保守兜底，不抛异常 —');
{
  const full = buildWav({ dataBytes: 1000 });
  const head = full.subarray(0, 12);
  const r = parseWavHeader(head, full.length, () => null);
  ok(r.ok === true, '仍返回 ok（保守结果）');
  ok(r.data_bytes === full.length - 44 && r.data_offset === 44, '按 44 字节兜底', JSON.stringify({ d: r.data_bytes, o: r.data_offset }));
  ok(r.duration_ms === null, '无采样率信息 → 时长为 null');
}
console.log('\n— ⑤ 截断录音：声明长度大于实际文件 —');
{
  const full = buildWav({ dataBytes: 8000 });
  const truncated = full.subarray(0, 44 + 4000);
  const r = parseWavHeader(truncated);
  ok(r.data_bytes === 4000, '取实际可用长度', String(r.data_bytes));
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
