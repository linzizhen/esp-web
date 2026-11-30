#!/usr/bin/env node
/**
 * 第 14 周：outbox 队列（纯单元，不起服务、不出网）
 * 锁死当堂验证：本地待发送不显示为已收；缓存满/丢弃不静默；恢复后旧数据标 backfill 不冒充实时；
 * 命令超期 expired 不再发送。
 */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/outbox.js'); } catch (e) { console.error('\n✗ 无法加载 lib/outbox.js：' + e.message + '\n'); process.exit(1); }
const { createOutbox } = lib;
function mk(over = {}) { const clk = { t: 1_800_000_000_000 }; const ob = createOutbox(Object.assign({ now: () => clk.t, maxMessages: 50, commandTtlMs: 60000, backfillThresholdMs: 5000 }, over)); return { ob, clk }; }

console.log('\n— ① 入队即 pending，不等于已收 —');
{
  const { ob } = mk();
  const r = ob.add({ kind: 'observation', payload: { temp_c: 25 } });
  ok(r.ok && r.message.status === 'pending', '新消息 pending', r.message.status);
  ok(ob.stats().pending === 1 && ob.stats().acked === 0, 'pending=1 acked=0（本地≠远端已收）');
}

console.log('\n— ② 立即发送成功 → acked，backfill=false —');
(async () => {
  const { ob } = mk();
  ob.add({ kind: 'observation', payload: { a: 1 } });
  const r = await ob.flush(async () => ({ ok: true }));
  const m = ob.list()[0];
  ok(m.status === 'acked' && m.acked_at != null, '发送成功 → acked 带补传时间');
  ok(m.backfill === false, '即时发送 backfill=false');
  ok(r.sent === 1 && r.acked === 1, 'flush 统计 sent/acked', JSON.stringify(r));

  console.log('\n— ③ 旧数据补传 → backfill=true，保留原始时间 —');
  {
    const { ob, clk } = mk();
    ob.add({ kind: 'observation', payload: { a: 2 }, observedAt: clk.t - 120000 });
    clk.t += 1000;
    await ob.flush(async () => ({ ok: true }));
    const m = ob.list()[0];
    ok(m.status === 'acked' && m.backfill === true, '★ 旧数据 acked 标 backfill=true', String(m.backfill));
    ok(m.observed_at === 1_800_000_000_000 - 120000 && m.acked_at === clk.t, '★ 原始时间 ≠ 补传时间');
  }

  console.log('\n— ④ 容量满：丢最旧观测并留 dropped（不静默）—');
  {
    const { ob, clk } = mk({ maxMessages: 3 });
    for (let i = 0; i < 3; i++) { ob.add({ kind: 'observation', payload: { i }, observedAt: clk.t + i }); }
    const r = ob.add({ kind: 'observation', payload: { i: 4 }, observedAt: clk.t + 9 });
    ok(r.ok && r.dropped && r.dropped.reason === 'queue_full', '★ 满时丢弃最旧并返回 dropped', JSON.stringify(r.dropped || {}));
    ok(ob.stats().messages === 3, '队列仍为容量 3');
    ok(ob.getDropped().length === 1 && ob.stats().dropped === 1, '丢弃记录可见（不静默）');
    ok(!ob.list().some((m) => m.payload && m.payload.i === 0), '最旧的一条（i=0）已被丢');
  }

  console.log('\n— ⑤ 命令超期 → expired，不再发送 —');
  {
    const { ob, clk } = mk({ commandTtlMs: 1000 });
    ob.add({ kind: 'command', payload: { cmd: 'collect' } });
    clk.t += 2000;
    let called = 0;
    const r = await ob.flush(async () => { called++; return { ok: true }; });
    const m = ob.list()[0];
    ok(m.status === 'expired', '★ 超期命令 → expired', m.status);
    ok(called === 0, '过期命令不发送（sendFn 未调用）');
    ok(r.expired === 1, 'flush 统计 expired');
  }

  console.log('\n— ⑥ 失败与重试 → backfill —');
  {
    const { ob } = mk();
    ob.add({ kind: 'observation', payload: { a: 3 } });
    await ob.flush(async () => { throw new Error('network down'); });
    let m = ob.list()[0];
    ok(m.status === 'failed' && m.attempts === 1 && /network/.test(m.last_error), '发送失败 → failed 带错误', m.status);
    await ob.flush(async () => ({ ok: true }));
    m = ob.list()[0];
    ok(m.status === 'acked' && m.backfill === true, '★ 重试成功 → acked 且 backfill=true');
  }

  console.log('\n— ⑦ 命令溢出拒绝新命令 —');
  {
    const { ob } = mk({ maxMessages: 1 });
    ob.add({ kind: 'command', payload: { c: 1 } });
    const r = ob.add({ kind: 'command', payload: { c: 2 } });
    ok(r.ok === false && r.error === 'queue_full', '满时新命令被拒', JSON.stringify(r));
  }

  console.log('\n— ⑧ 取消命令不再发送（取消优先级）—');
  {
    const { ob } = mk();
    const r = ob.add({ kind: 'command', payload: { c: 1 } });
    const c = ob.cancel(r.message.id);
    ok(c.ok && ob.list()[0].status === 'cancelled', '取消 → cancelled', ob.list()[0].status);
    let called = 0;
    await ob.flush(async () => { called++; return { ok: true }; });
    ok(called === 0, '★ 已取消命令不发送');
  }

  console.log('\n— ⑨ 重启后待发送不丢（持久化）—');
  {
    const f = require('node:path').join(require('node:os').tmpdir(), `outbox-persist-${process.pid}.ndjson`);
    try { require('node:fs').rmSync(f, { force: true }); } catch (_) {}
    const a = createOutbox({ now: () => 1_800_000_000_000, recordsFile: f });
    a.add({ kind: 'observation', payload: { keep: 1 } });
    a.add({ kind: 'command', payload: { cmd: 'collect' } });
    await a.flush(async () => { throw new Error('offline'); });
    const before = a.stats();
    const b = createOutbox({ now: () => 1_800_000_000_000 + 1000, recordsFile: f });
    const after = b.stats();
    ok(after.messages === before.messages, '★ 重启后消息条数保留', `${before.messages}->${after.messages}`);
    ok(after.failed === before.failed, '★ 重启后失败态保留（本地已保存）', `${before.failed}->${after.failed}`);
    ok(b.list().every((m) => m.observed_at > 0), '重启后仍带原始时间');
    try { require('node:fs').rmSync(f, { force: true }); } catch (_) {}
  }

  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
