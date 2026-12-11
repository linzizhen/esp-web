#!/usr/bin/env node
/** lib/voice-timings.js 单测（从 server.js 抽出的纯函数，行为必须一致） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/voice-timings.js'); } catch (e) { console.error('\n✗ 无法加载：' + e.message + '\n'); process.exit(1); }
const { p50, buildVoiceTimingsView } = lib;

console.log('\n— ① p50 中位数 —');
{
  ok(p50([]) === null, '空数组 → null');
  ok(p50([5]) === 5, '单个值');
  ok(p50([1, 3, 2]) === 2, '奇数个取中间');
  ok(p50([1, 2, 3, 4]) === 3, '偶数个四舍五入(2.5)→3', String(p50([1, 2, 3, 4])));
  ok(p50([10, 'x', null, 20]) === 15, '忽略非数字', String(p50([10, 'x', null, 20])));
  ok(p50([NaN, undefined]) === null, '全是非数字 → null');
}

console.log('\n— ② 时序视图：过滤与排序 —');
{
  const history = [
    { request_id: 'r1', timings: { to_first_feedback_ms: 100, to_task_done_ms: 900 }, at: 1 },
    { stage: 'no-timings' },
    null,
    { request_id: 'r2', timings: { to_first_feedback_ms: 300, to_task_done_ms: 700 }, at: 2 },
    { request_id: 'r3', timings: { to_first_feedback_ms: 200, to_task_done_ms: 800 }, at: 3 },
  ];
  const v = buildVoiceTimingsView({ history, limit: 10, injectMs: 0, cancelledRids: 2, clarifySessions: 1 });
  ok(v.ok === true && v.count === 3, '只统计带 timings 的事件', String(v.count));
  ok(v.recent[0].request_id === 'r3', '最近的排最前');
  ok(v.p50.to_first_feedback_ms === 200, 'first_feedback 中位数 200', String(v.p50.to_first_feedback_ms));
  ok(v.p50.to_task_done_ms === 800, 'task_done 中位数 800', String(v.p50.to_task_done_ms));
  ok(v.cancelled_rids === 2 && v.clarify_sessions === 1, '计数器透传');
}

console.log('\n— ③ 时序视图：limit 与缺省值 —');
{
  const history = Array.from({ length: 50 }, (_, i) => ({ request_id: 'r' + i, timings: { to_first_feedback_ms: i, to_task_done_ms: i * 2 } }));
  const v = buildVoiceTimingsView({ history, limit: 5 });
  ok(v.count === 5, 'limit 生效', String(v.count));
  ok(v.recent[0].request_id === 'r49', '取最新 5 条');
  const empty = buildVoiceTimingsView({});
  ok(empty.count === 0 && empty.p50.to_first_feedback_ms === null, '空历史 → count 0 / p50 null');
  ok(empty.inject_ms === 0 && empty.cancelled_rids === 0, '缺省值安全');
}

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
