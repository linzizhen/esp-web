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
 * 纯逻辑：now / 落盘可注入，单测不起服务、不出网。
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SOURCES = ['motion', 'network', 'position'];
const DEFAULT_STALE = { motion: 2000, network: 8000, position: 60000 };
const OK_STATUSES = ['success', 'no_fix', 'failed'];

function createSourceStatus(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const sources = Array.isArray(opts.sources) ? opts.sources.slice() : DEFAULT_SOURCES.slice();
  const staleBy = Object.assign({}, DEFAULT_STALE, opts.staleMsBySource || {});
  const recordsFile = opts.recordsFile;

  let obs = [];
  if (recordsFile && fs.existsSync(recordsFile)) {
    try {
      obs = fs.readFileSync(recordsFile, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
    } catch (_) { obs = []; }
  }

  function persistAppend(rec) {
    if (!recordsFile) return;
    try { fs.mkdirSync(path.dirname(recordsFile), { recursive: true }); fs.appendFileSync(recordsFile, JSON.stringify(rec) + '\n'); } catch (_) { /* 落盘失败不阻断 */ }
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
    persistAppend(rec);
    return { ok: true, record: rec };
  }

  function get(source) {
    if (!sources.includes(source)) return null;
    const list = obs.filter((o) => o.source === source).slice().sort((a, b) => a.received_at - b.received_at);
    if (!list.length) {
      return { source, status: 'not_attempted', observed_at: null, received_at: null, age_ms: null, sample: null, last_fix: null, attempts: 0 };
    }
    const last = list[list.length - 1];
    const successes = list.filter((o) => o.status === 'success').sort((a, b) => a.observed_at - b.observed_at);
    const lastFixRec = successes.length ? successes[successes.length - 1] : null;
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

module.exports = { createSourceStatus, DEFAULT_SOURCES, DEFAULT_STALE, OK_STATUSES };
