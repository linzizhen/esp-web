'use strict';
/**
 * 第 14 周：outbox 队列（本地已保存 → 远端待接收 → 已接收）
 *
 * 关键语义：
 *   · pending = 本地已保存、远端未接收（不得显示为已收）；
 *   · acked 带 acked_at（补传时间），与 observed_at（原始时间）分开；补传标 backfill；
 *   · 容量满：观测丢最旧并写 dropped 记录（不静默）；命令溢出拒绝新命令；
 *   · 命令 pending 超 TTL → expired，不再发送旧指令。
 * 纯逻辑：now / sendFn / 落盘可注入。
 */
function createOutbox(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const maxMessages = Number.isFinite(opts.maxMessages) ? opts.maxMessages : 50;
  const commandTtlMs = Number.isFinite(opts.commandTtlMs) ? opts.commandTtlMs : 60000;
  const backfillThresholdMs = Number.isFinite(opts.backfillThresholdMs) ? opts.backfillThresholdMs : 5000;

  const messages = [];
  const dropped = [];
  let seq = 0;

  function stats() {
    const s = { messages: messages.length, pending: 0, sending: 0, acked: 0, failed: 0, expired: 0, cancelled: 0, dropped: dropped.length };
    for (const m of messages) { if (s[m.status] != null) s[m.status]++; }
    return s;
  }

  /** 取消一条尚未发送/失败的命令（取消优先级高于补传：取消后不再发送）。 */
  function cancel(id) {
    const m = messages.find((x) => x.id === id);
    if (!m) return { ok: false, error: 'not_found' };
    if (m.status === 'acked') return { ok: false, error: 'already_acked' };
    m.status = 'cancelled';
    m.last_error = 'cancelled';
    return { ok: true, message: m };
  }

  function add(input = {}) {
    const kind = input.kind === 'command' ? 'command' : (input.kind === 'event' ? 'event' : 'observation');
    const observedAt = Number.isFinite(input.observedAt) ? input.observedAt : now();
    let droppedInfo = null;
    if (messages.length >= maxMessages) {
      if (kind === 'command') return { ok: false, error: 'queue_full' };
      let idx = messages.findIndex((m) => m.kind === 'observation' && m.status === 'pending');
      if (idx < 0) idx = messages.findIndex((m) => m.status === 'pending');
      if (idx < 0) return { ok: false, error: 'queue_full' };
      const victim = messages[idx];
      messages.splice(idx, 1);
      droppedInfo = { reason: 'queue_full', dropped_id: victim.id, kind: victim.kind, observed_at: victim.observed_at, dropped_at: now() };
      dropped.push(droppedInfo);
    }
    const msg = {
      id: 'msg-' + (++seq),
      kind,
      payload: input.payload || null,
      observed_at: observedAt,
      created_at: now(),
      status: 'pending',
      sent_at: null,
      acked_at: null,
      backfill: false,
      attempts: 0,
      last_error: null,
    };
    messages.push(msg);
    return { ok: true, message: msg, dropped: droppedInfo };
  }

  async function flush(sendFn) {
    const summary = { sent: 0, acked: 0, failed: 0, expired: 0 };
    const candidates = messages.filter((m) => m.status === 'pending' || m.status === 'failed').slice()
      .sort((a, b) => a.observed_at - b.observed_at);
    for (const m of candidates) {
      if (m.kind === 'command' && (now() - m.created_at) > commandTtlMs) {
        m.status = 'expired'; m.last_error = 'command_expired'; summary.expired++;
        continue;
      }
      const prior = m.attempts || 0;
      m.attempts = prior + 1;
      m.sent_at = now();
      m.status = 'sending';
      summary.sent++;
      try {
        const res = sendFn ? await sendFn(m) : { ok: true };
        if (res && res.ok === false) throw new Error(res.error || 'send_failed');
        m.status = 'acked';
        m.acked_at = now();
        m.backfill = ((m.acked_at - m.observed_at) > backfillThresholdMs) || prior > 0;
        m.last_error = null;
        summary.acked++;
      } catch (e) {
        m.status = 'failed';
        m.last_error = String((e && e.message) || e || 'send_failed');
        summary.failed++;
      }
    }
    return summary;
  }

  function list(limit) {
    const n = Number.isFinite(limit) ? limit : messages.length;
    return messages.slice(-n);
  }
  function getDropped() { return dropped.slice(); }

  return { add, flush, list, getDropped, stats, cancel };
}

module.exports = { createOutbox };
