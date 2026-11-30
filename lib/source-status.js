'use strict';
/**
 * 第 10 周：多源状态机（区分「观测」与「当前状态」）
 *
 * 每来源独立记录 observed_at（来源观测时间）与 received_at（服务端接收时间），
 * 状态：not_attempted / no_fix / success / stale / failed。
 * 关键语义：
 *   · age 用 observed_at 计算 —— 补传的旧数据会显示为陈旧，不冒充新鲜；
 *   · no_fix 是独立状态（GNSS 无有效解），不等于 failed（设备故障）；
 *   · 无 success 观测时 sample / last_fix 为空 —— 绝不补造位置。
 *
 * 性能约束（2026-11-30 优化）：
 *   · 启动只读文件**尾部** maxInMemory 行，不全量加载（真实文件曾达 47MB/28 万行，
 *     全量 readFileSync + split 会让进程常驻内存暴涨、启动变慢）；
 *   · 内存中最多保留 maxInMemory 条（FIFO 淘汰），不无界增长；
 *   · 按来源建索引，get()/list() 不再是全量 filter+sort；
 *   · 落盘文件超过 maxFileBytes 时轮转为 `<file>.1`，避免单个 NDJSON 无限膨胀。
 * 纯逻辑：now / 落盘可注入，单测不起服务、不出网。
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SOURCES = ['motion', 'network', 'position'];
const DEFAULT_STALE = { motion: 2000, network: 8000, position: 60000 };
const OK_STATUSES = ['success', 'no_fix', 'failed'];
const DEFAULT_MAX_IN_MEMORY = 5000;
const DEFAULT_MAX_FILE_BYTES = 8 * 1024 * 1024;
const TAIL_READ_MAX_BYTES = 32 * 1024 * 1024;

/** 从文件尾部读最多 maxLines 行（倒着分块读，避免整文件进内存）。 */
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
    if (pos > 0) lines = lines.slice(1);          // 首行可能被截断，丢掉
    lines = lines.filter((l) => l.trim());
    return lines.length > maxLines ? lines.slice(-maxLines) : lines;
  } finally { fs.closeSync(fd); }
}

function createSourceStatus(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const sources = Array.isArray(opts.sources) ? opts.sources.slice() : DEFAULT_SOURCES.slice();
  const staleBy = Object.assign({}, DEFAULT_STALE, opts.staleMsBySource || {});
  const recordsFile = opts.recordsFile;
  const maxInMemory = Number.isFinite(opts.maxInMemory) ? opts.maxInMemory : DEFAULT_MAX_IN_MEMORY;
  const maxFileBytes = Number.isFinite(opts.maxFileBytes) ? opts.maxFileBytes : DEFAULT_MAX_FILE_BYTES;

  let obs = [];
  const bySource = new Map(sources.map((s) => [s, []]));
  let fileBytes = 0;

  if (recordsFile && fs.existsSync(recordsFile)) {
    try {
      fileBytes = fs.statSync(recordsFile).size;
      for (const line of readTailLines(recordsFile, maxInMemory)) {
        let rec = null;
        try { rec = JSON.parse(line); } catch (_) { rec = null; }
        if (rec && sources.includes(rec.source)) obs.push(rec);
      }
      for (const rec of obs) bySource.get(rec.source).push(rec);
    } catch (_) { obs = []; }
  }

  function evict() {
    while (obs.length > maxInMemory) {
      const v = obs.shift();
      const arr = bySource.get(v.source);
      if (arr && arr.length && arr[0] === v) arr.shift();
      else if (arr) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); }
    }
  }

  function appendLine(line) {
    if (!recordsFile) return;
    const buf = Buffer.from(line + '\n', 'utf8');
    try {
      fs.mkdirSync(path.dirname(recordsFile), { recursive: true });
      /* 轮转：超阈值时把当前文件改名为 .1（覆盖旧的 .1），重新开始写，避免无界增长 */
      if (fileBytes + buf.length > maxFileBytes && fileBytes > 0) {
        try { fs.rmSync(recordsFile + '.1', { force: true }); } catch (_) {}
        try { fs.renameSync(recordsFile, recordsFile + '.1'); } catch (_) {}
        fileBytes = 0;
      }
      fs.appendFileSync(recordsFile, buf);
      fileBytes += buf.length;
    } catch (_) { /* 落盘失败不阻断 */ }
  }

  function observe(o = {}) {
    if (!sources.includes(o.source)) return { ok: false, error: 'unknown_source' };
    if (!OK_STATUSES.includes(o.status)) return { ok: false, error: 'bad_status' };
    const rec = {
      source: o.source,
      observed_at: Number.isFinite(o.observedAt) ? o.observedAt : now(),
      received_at: Number.isFinite(o.receivedAt) ? o.receivedAt : now(),
      status: o.status,
      sample: o.sample == null ? null : o.sample,
      raw: o.raw || null,
      replay: !!o.replay,
    };
    obs.push(rec);
    bySource.get(rec.source).push(rec);
    evict();
    appendLine(JSON.stringify(rec));
    return { ok: true, record: rec };
  }

  function get(source) {
    if (!sources.includes(source)) return null;
    const list = (bySource.get(source) || []).slice().sort((a, b) => a.received_at - b.received_at);
    if (!list.length) {
      return { source, status: 'not_attempted', observed_at: null, received_at: null, age_ms: null, sample: null, last_fix: null, attempts: 0 };
    }
    const last = list[list.length - 1];
    let lastFixRec = null;
    for (const r of list) if (r.status === 'success' && (!lastFixRec || r.observed_at >= lastFixRec.observed_at)) lastFixRec = r;
    const lastFix = lastFixRec ? { observed_at: lastFixRec.observed_at, received_at: lastFixRec.received_at, sample: lastFixRec.sample } : null;

    let status, age = null, sample = null;
    if (last.status === 'no_fix') status = 'no_fix';
    else if (last.status === 'failed') status = 'failed';
    else {
      age = Math.max(0, now() - last.observed_at);
      const lim = Number.isFinite(staleBy[source]) ? staleBy[source] : 5000;
      status = age <= lim ? 'success' : 'stale';
      sample = last.sample;
    }
    return { source, status, observed_at: last.observed_at, received_at: last.received_at, age_ms: age, sample, last_fix: lastFix, attempts: list.length };
  }

  function list() { return sources.map((s) => get(s)); }

  function observations(limit) {
    const n = Number.isFinite(limit) ? limit : 100;
    return obs.slice(-n);
  }

  return { observe, get, list, observations, sources: sources.slice() };
}

module.exports = { createSourceStatus, DEFAULT_SOURCES, DEFAULT_STALE, OK_STATUSES, readTailLines, DEFAULT_MAX_IN_MEMORY, DEFAULT_MAX_FILE_BYTES };
