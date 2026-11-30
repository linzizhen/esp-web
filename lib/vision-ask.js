'use strict';
/**
 * 第 9 周：视觉事件触发的主动询问（纯状态机）
 *
 * 课程问题：画面无法使用时，系统能否主动询问「是否重拍」，并尊重用户选择？
 *
 * 规则（见 docs/week9-proactive-ask-design.md）：
 *   · 触发：一次推理 usability ∈ {blocked, overexposed, blurred} 或 outcome=low_score；
 *   · 去重：同一 inference_id 只问一次；有 pending 时新的不可用沿用，不叠加；
 *   · 忽略 → ignored + 冷却；超时 → timeout（视同忽略但不记为拒绝）+ 冷却；
 *   · 确认 → confirmed（无冷却，可继续重拍）；
 *   · 人工纠正「其实可用」→ resolved_by_correction，解除询问。
 *
 * 纯逻辑：时间/ID/落盘全部可注入，单测不起服务、不出网。
 */

const fs = require('node:fs');
const path = require('node:path');

const TRIGGER_USABILITY = ['blocked', 'overexposed', 'blurred'];

/** 是否构成「画面不可用/可疑」事件 */
function shouldAsk(rec) {
  if (!rec || typeof rec !== 'object') return false;
  if (TRIGGER_USABILITY.includes(rec.usability)) return true;
  if (rec.outcome === 'low_score') return true;
  return false;
}

function defaultGenId(ms) {
  const d = new Date(ms);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const rand = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `ask-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}-${rand}`;
}

function createVisionAsk(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const cooldownMs = Number.isFinite(opts.cooldownMs) ? opts.cooldownMs : 60000;
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 30000;
  const enabled = opts.enabled !== false;
  const genId = typeof opts.genId === 'function' ? opts.genId : defaultGenId;
  const recordsFile = opts.recordsFile;
  const keep = Number.isFinite(opts.keep) ? opts.keep : 200;

  let asks = [];
  let cooldownUntil = 0;

  if (recordsFile && fs.existsSync(recordsFile)) {
    try {
      asks = fs.readFileSync(recordsFile, 'utf8').split('\n')
        .map((l) => l.trim()).filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
        .filter(Boolean);
    } catch (_) { asks = []; }
  }

  function persist() {
    if (!recordsFile) return;
    try {
      fs.mkdirSync(path.dirname(recordsFile), { recursive: true });
      const trimmed = asks.length > keep ? asks.slice(asks.length - keep) : asks;
      const tmp = recordsFile + '.tmp';
      fs.writeFileSync(tmp, trimmed.map((a) => JSON.stringify(a)).join('\n') + (trimmed.length ? '\n' : ''));
      fs.renameSync(tmp, recordsFile);
    } catch (_) { /* 落盘失败不阻断询问 */ }
  }

  function current() {
    return asks.find((a) => a.state === 'pending') || null;
  }

  function cooldown() {
    return { active: now() < cooldownUntil, until: cooldownUntil || null };
  }

  function sweep() {
    const p = current();
    if (p && now() - p.created_at > timeoutMs) {
      p.state = 'timeout';
      p.resolved_at = now();
      p.via = null;
      cooldownUntil = now() + cooldownMs;
      persist();
    }
  }

  function maybeCreate(rec) {
    if (!enabled) return { ask: null, reason: 'disabled' };
    sweep();
    if (!shouldAsk(rec)) return { ask: null, reason: 'not_unusable' };

    const prior = asks.find((a) => a.inference_id === rec.inference_id);
    if (prior) {
      return prior.state === 'pending'
        ? { ask: prior, reason: 'existing' }
        : { ask: null, reason: 'already_asked' };
    }

    const cur = current();
    if (cur) return { ask: cur, reason: 'pending_other' };

    if (now() < cooldownUntil) {
      return { ask: null, reason: 'cooldown', cooldown: { active: true, until: cooldownUntil } };
    }

    // 低分触发时，原因应写「把握低」，而不是照抄可用性文案（否则会出现「画面可用，是否重拍」的矛盾）
    const reasonText = rec.outcome === 'low_score'
      ? '模型把握较低（自报分数低于阈值），建议重拍'
      : (rec.usability_reason || '画面不可用');

    const ask = {
      ask_id: genId(now()),
      inference_id: rec.inference_id || null,
      shot_id: rec.shot_id || null,
      reason: reasonText,
      usability: rec.usability || null,
      outcome: rec.outcome || null,
      created_at: now(),
      resolved_at: null,
      state: 'pending',
      via: null,
    };
    asks.push(ask);
    persist();
    return { ask, reason: 'created' };
  }

  function respond(askId, decision, via) {
    const ask = asks.find((a) => a.ask_id === askId);
    if (!ask) return { ok: false, error: 'not_found' };
    if (ask.state !== 'pending') return { ok: false, error: 'not_pending', ask };
    if (decision !== 'confirm' && decision !== 'ignore') return { ok: false, error: 'bad_decision' };
    ask.state = decision === 'confirm' ? 'confirmed' : 'ignored';
    ask.via = via || 'ui';
    ask.resolved_at = now();
    if (decision === 'ignore') cooldownUntil = now() + cooldownMs;
    persist();
    return { ok: true, ask };
  }

  function resolveByCorrection(inferenceId) {
    const ask = asks.find((a) => a.state === 'pending' && a.inference_id === inferenceId);
    if (!ask) return { resolved: false };
    ask.state = 'resolved_by_correction';
    ask.via = 'correction';
    ask.resolved_at = now();
    persist();
    return { resolved: true, ask };
  }

  function list() { return asks.slice(); }

  return { maybeCreate, current, respond, sweep, resolveByCorrection, list, cooldown };
}

module.exports = { createVisionAsk, shouldAsk, TRIGGER_USABILITY };
