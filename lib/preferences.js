'use strict';
/**
 * 第 12 周：用户偏好引擎（显式有限规则 + 版本化 + 可回退）
 *
 * 五类反馈：confirm / correct / ignore / later / restore_default。
 *   - confirm/correct/ignore：对同一 eventKey **静默至重置**（「这次不用提醒」）；
 *   - later：snooze 到 now+ttl，到期自动恢复；
 *   - restore_default：清空本轮偏好。
 * 每次变更生成版本快照（可回退）。仅显式规则，非在线训练/自动学习。
 * 纯逻辑：now / 落盘可注入；单测不起服务、不出网。
 */
const fs = require('node:fs');
const path = require('node:path');

const DECISIONS = ['confirm', 'correct', 'ignore', 'later', 'restore_default'];
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const clone = (o) => JSON.parse(JSON.stringify(o));
const emptyPrefs = () => ({ muted: {}, snoozed: {} });

function createPreferences(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const recordsFile = opts.recordsFile;
  const defaultTtlMs = Number.isFinite(opts.defaultTtlMs) ? opts.defaultTtlMs : DEFAULT_TTL_MS;

  let versions = [];
  if (recordsFile && fs.existsSync(recordsFile)) {
    try {
      versions = fs.readFileSync(recordsFile, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean)
        .filter((v) => v && typeof v.version === 'number' && v.prefs);
    } catch (_) { versions = []; }
  }
  let currentVersion = versions.length ? versions[versions.length - 1].version : 0;
  let prefs = versions.length ? clone(versions[versions.length - 1].prefs) : emptyPrefs();
  const stats = { feedback: 0, checks: 0, suppressedHits: 0 };

  function persist(v) {
    if (!recordsFile) return;
    try { fs.mkdirSync(path.dirname(recordsFile), { recursive: true }); fs.appendFileSync(recordsFile, JSON.stringify(v) + '\n'); } catch (_) { /* ignore */ }
  }
  function newVersion(action, key, snapshot) {
    currentVersion += 1;
    const v = { version: currentVersion, at: now(), action, key: key || null, prefs: clone(snapshot) };
    versions.push(v); persist(v);
    return v;
  }

  function applyFeedback(input = {}) {
    const decision = input.decision;
    if (!DECISIONS.includes(decision)) return { ok: false, error: 'bad_decision' };
    if (decision !== 'restore_default' && !input.eventKey) return { ok: false, error: 'event_key_required' };
    const next = clone(prefs);
    const key = input.eventKey || null;
    if (decision === 'restore_default') {
      prefs = emptyPrefs();
    } else if (decision === 'later') {
      const ttl = Number.isFinite(input.ttlMs) ? input.ttlMs : defaultTtlMs;
      next.snoozed[key] = now() + ttl;
      delete next.muted[key];
      prefs = next;
    } else { // confirm / correct / ignore
      next.muted[key] = null;      // 静默至重置
      delete next.snoozed[key];
      prefs = next;
    }
    stats.feedback += 1;
    const v = newVersion(decision, key, prefs);
    return { ok: true, version: v.version, prefs: clone(prefs) };
  }

  function isSuppressed(eventKey) {
    stats.checks += 1;
    const t = now();
    let hit = false;
    if (Object.prototype.hasOwnProperty.call(prefs.muted, eventKey)) {
      const exp = prefs.muted[eventKey];
      if (exp == null || t < exp) hit = true; else delete prefs.muted[eventKey];
    }
    if (Object.prototype.hasOwnProperty.call(prefs.snoozed, eventKey)) {
      const until = prefs.snoozed[eventKey];
      if (t < until) hit = true; else delete prefs.snoozed[eventKey];
    }
    if (hit) stats.suppressedHits += 1;
    return hit;
  }

  function rollback(version) {
    const target = versions.find((v) => v.version === version);
    if (!target) return { ok: false, error: 'version_not_found' };
    prefs = clone(target.prefs);
    const v = newVersion('rollback', 'from:' + version, prefs);
    return { ok: true, version: v.version, from: version, prefs: clone(prefs) };
  }

  function reset() { return applyFeedback({ decision: 'restore_default' }); }

  function getState() {
    return { version: currentVersion, prefs: clone(prefs), versions: versions.map((v) => ({ version: v.version, at: v.at, action: v.action, key: v.key, prefs: clone(v.prefs) })), stats: Object.assign({}, stats) };
  }

  return { applyFeedback, isSuppressed, rollback, reset, getState, DECISIONS };
}

module.exports = { createPreferences, DECISIONS, DEFAULT_TTL_MS };
