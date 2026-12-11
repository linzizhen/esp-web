#!/usr/bin/env node
/** public/lib/voice-event-pure.js 单测 */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../public/lib/voice-event-pure.js'); } catch (e) { console.error('\n✗ 无法加载：' + e.message + '\n'); process.exit(1); }
const { voiceEventRow } = lib;
const deps = {
  textOf: (k) => ({ recorded: '已录音', asr_failed: '识别失败', timeout: '超时' }[k]),
  fmtClock: (ts) => 'T' + ts,
  escHtml: (s) => String(s).replace(/</g, '&lt;').replace(/>/g, '&gt;'),
};

console.log('\n— ① 状态快照（有 stage）—');
{
  const r = voiceEventRow({ stage: 'recorded', at: 100, transcript: '打开灯', audio_id: 'a1' }, deps);
  ok(r.key === 'recorded' && r.t === 'T100', 'key/t 正确', JSON.stringify({ k: r.key, t: r.t }));
  ok(r.text.includes('已录音'), '中文标签');
  ok(r.text.includes('「打开灯」') && r.text.includes('a1'), '包含转写与 audio_id');
  ok(r.cls === '', '非失败事件 cls 为空');
}
console.log('\n— ② 事件流水（只有 ev）与失败标记 —');
{
  const r = voiceEventRow({ ev: 'asr_failed', updated_at: 5, reason: 'no_speech' }, deps);
  ok(r.key === 'asr_failed' && r.cls === 'fail', '失败事件标 cls=fail', r.cls);
  ok(r.t === 'T5', '优先 at，其次 updated_at');
  ok(r.text.includes('识别失败') && r.text.includes('no_speech'), '含标签与原因');
  const unknown = voiceEventRow({ ev: 'weird' }, deps);
  ok(unknown.text.includes('weird'), '未知事件退化为 key 本身（不吞掉）');
  const none = voiceEventRow({}, deps);
  ok(none.text.includes('未知事件') && none.t === '—', '完全空记录 → 未知事件 / 时间占位');
}
console.log('\n— ③ 转义与优先级 —');
{
  const r = voiceEventRow({ stage: 'timeout', at: 1, transcript: '<b>x</b>' }, deps);
  ok(r.text.includes('&lt;b&gt;'), '输出经过 escHtml', r.text);
  const both = voiceEventRow({ stage: 'recorded', at: 1, transcript: 'T', detail: 'D' }, deps);
  ok(both.text.includes('「T」') && !both.text.includes('「D」'), 'transcript 优先于 detail');
  const reply = voiceEventRow({ stage: 'recorded', at: 1, reply: '好的', intent: 'query' }, deps);
  ok(reply.text.includes('intent=query') && reply.text.includes('好的'), '带 reply/intent');
}
console.log('\n— ④ 不传依赖时也能工作（默认可选）—');
{
  const r = voiceEventRow({ ev: 'x', at: 9, detail: 'd' });
  ok(typeof r.text === 'string' && r.t === '9', '缺省依赖回退为原样字符串', JSON.stringify(r.t));
}
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
