'use strict';
/**
 * 第 14 周：outbox 队列（本地已保存 → 远端待接收 → 已接收）
 *
 * 关键语义：
 *   · pending = 本地已保存、远端未接收（不得显示为已收）；
 *   · acked 带 acked_at（补传时间），与 observed_at（原始时间）分开；补传标 backfill；
 *   · 容量满：观测丢最旧并写 dropped 记录（不静默）；命令溢出拒绝新命令；
 *   · 命令 pending 超 TTL → expired，不再发送旧指令；取消 → cancelled，不发送。
 *
 * 持久化（2026-11-30 新增）：传入 recordsFile 后，每次状态变化追加一条快照；
 * 启动读尾部并按 id 回放（last-wins），因此**重启后待发送消息不丢**——
 * 这是「本地已保存」语义能跨重启成立的前提。文件超 maxFileBytes 时轮转为 .1。
 * 纯逻辑：now / sendFn / 落盘可注入。
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_IN_MEMORY = 500;
const DEFAULT_MAX_FILE_BYTES = 4 * 1024 * 1024;
const TAIL_READ_MAX_BYTES = 16 * 1024 * 1024;

/** 从文件尾部读最多 maxLines 行（避免整文件进内存）。 */
function readTailLines(file, maxLines) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    let pos = size;
    const chunks = [];
    let newlines = 0;
    let readBytes = 0;
    const CHUNK = 65536;
    while (pos > 0 && newlines <= maxLines && readBytes < TAIL_READ_MAX_BYTES) {
      const len = Math.min(CHUNK, pos);
      pos -= len;
      const buf = Buffer.allocUnsafe(len);
      fs.readSync(fd, buf, 0, len, pos);
      chunks.unshift(buf);
      readBytes += len;
      for (let i = 0; i < len; i++) if (buf[i] === 10) newlines++;
    }
    let lines = Buffer.concat(chunks).toString('utf8').split('\n');
    if (pos > 0) lines = lines.slice(1);
    return lines.filter((l) => l.trim());
  } finally { fs.closeSync(fd); }
}

function createOutbox(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const maxMessages = Number.isFinite(opts.maxMessages) ? opts.maxMessages : 50;
  const commandTtlMs = Number.isFinite(opts.commandTtlMs) ? opts.commandTtlMs : 60000;
  const backfillThresholdMs = Number.isFinite(opts.backfillThresholdMs) ? opts.backfillThresholdMs : 5000;
  const recordsFile = opts.recordsFile || null;
  const maxFileBytes = Number.isFinite(opts.maxFileBytes) ? opts.maxFileBytes : DEFAULT_MAX_FILE_BYTES;
  const maxInMemory = Number.isFinite(opts.maxInMemory) ? opts.maxInMemory : DEFAULT_MAX_IN_MEMORY;

  let messages = [];
  const dropped = [];
  let seq = 0;
  let fileBytes = 0;

  // ---- 启动回放：按 id 取最后一条快照（last-wins），保持 created_at 顺序 ----
  if (recordsFile && fs.existsSync(recordsFile)) {
    try {
      fileBytes = fs.statSync(recordsFile).size;
      const byId = new Map();
      for (const line of readTailLines(recordsFile, maxInMemory * 4)) {
        let r = null; try { r = JSON.parse(line); } catch (_) { r = null; }
        if (!r || !r.id) continue;
        if (r._drop) { dropped.push(r._drop); continue; }
        byId.set(r.id, r);
      }
      messages = [...byId.values()].sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
      for (const m of messages) {
        const n = Number(String(m.id || '').replace(/^msg-/, ''));
        if (Number.isFinite(n) && n > seq) seq = n;
      }
    } catch (_) { messages = []; }
  }

  function persist(m) {
    if (!recordsFile) return;
    const buf = Buffer.from(JSON.stringify(m) + '\n', 'utf8');
    try {
      fs.mkdirSync(path.dirname(recordsFile), { recursive: true });
      if (fileBytes + buf.length > maxFileBytes && fileBytes > 0) {
        try { fs.rmSync(recordsFile + '.1', { force: true }); } catch (_) {}
        try { fs.renameSync(recordsFile, recordsFile + '.1'); } catch (_) {}
        fileBytes = 0;
      }
      fs.appendFileSync(recordsFile, buf);
      fileBytes += buf.length;
    } catch (_) { /* 落盘失败不阻断内存状态 */ }
  }

  function stats() {
    const s = { messages: messages.length, pending: 0, sending: 0, acked: 0, failed: 0, expired: 0, cancelled: 0, dropped: dropped.length };
    for (const m of messages) { if (s[m.status] != null) s[m.status]++; }
    return s;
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
      if (recordsFile) { try { fs.appendFileSync(recordsFile, JSON.stringify({ _drop: droppedInfo }) + '\n'); } catch (_) {} }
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
    persist(msg);
    return { ok: true, message: msg, dropped: droppedInfo };
  }

  async function flush(sendFn) {
    const summary = { sent: 0, acked: 0, failed: 0, expired: 0 };
    const candidates = messages.filter((m) => m.status === 'pending' || m.status === 'failed').slice()
      .sort((a, b) => a.observed_at - b.observed_at);
    for (const m of candidates) {
      if (m.kind === 'command' && (now() - m.created_at) > commandTtlMs) {
        m.status = 'expired'; m.last_error = 'command_expired'; summary.expired++;
        persist(m);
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
      persist(m);
    }
    return summary;
  }

  function cancel(id) {
    const m = messages.find((x) => x.id === id);
    if (!m) return { ok: false, error: 'not_found' };
    if (m.status === 'acked') return { ok: false, error: 'already_acked' };
    m.status = 'cancelled';
    m.last_error = 'cancelled';
    persist(m);
    return { ok: true, message: m };
  }

  function list(limit) {
    const n = Number.isFinite(limit) ? limit : messages.length;
    return messages.slice(-n);
  }
  function getDropped() { return dropped.slice(); }

  return { add, flush, list, getDropped, stats, cancel };
}

module.exports = { createOutbox, readTailLines };
