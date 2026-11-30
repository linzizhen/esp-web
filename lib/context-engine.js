'use strict';
/**
 * 第 11 周：交互上下文引擎（原始观测 → 派生状态 → 交互决策）
 *
 * 用有限规则 + 有效时间窗把多源观测变成「已知事实 + 待确认 + 冲突」，并保留
 * 证据来源、更新时间与规则版本。硬约束：
 *   · 不产出任何「危险/安全」判断（摄像头遮挡只表达「画面不可用/可能遮挡」）；
 *   · 陈旧/无有效位置的坐标一律标「上次有效位置…不是当前位置」，绝不冒充当前；
 *   · 每条事实带 kind=observed|derived 与 rule_version，明确区分观测与推断。
 */
const DEFAULT_WINDOWS = { motion: 2000, position: 60000, network: 10000 };

function fmtAge(ms) { if (ms == null) return '—'; if (ms < 1000) return ms + ' ms'; return (ms / 1000).toFixed(1) + ' s'; }

function createContextEngine(opts = {}) {
  const now = typeof opts.now === 'function' ? opts.now : Date.now;
  const ruleVersion = opts.ruleVersion || 'ctx-rules-v1';
  const win = Object.assign({}, DEFAULT_WINDOWS, opts.windows || {});
  const moveG = Number.isFinite(opts.motionMoveG) ? opts.motionMoveG : 0.25;

  function buildContext(input = {}) {
    const list = Array.isArray(input.sources) ? input.sources : [];
    const map = {}; for (const s of list) map[s.source] = s;
    const observations = list.map((s) => ({
      source: s.source, status: s.status,
      observed_at: s.observed_at != null ? s.observed_at : null,
      received_at: s.received_at != null ? s.received_at : null,
      age_ms: s.age_ms != null ? s.age_ms : null,
      sample: s.sample != null ? s.sample : null,
    }));
    const derived = { motion: 'unknown', position: 'missing', network: 'unknown', camera: 'unknown' };
    const known = [];
    const pending = [];
    const conflicts = [];
    const add = (text, kind, source, observedAt, ageMs) => known.push({ text, kind, source, observed_at: observedAt != null ? observedAt : null, age_ms: ageMs != null ? ageMs : null, rule_version: ruleVersion });

    // ---- 运动（单条加速度规则，derived）----
    const m = map.motion;
    if (m && m.status === 'success' && m.age_ms != null && m.age_ms <= win.motion && m.sample) {
      const ax = Number(m.sample.acc_x_g) || 0, ay = Number(m.sample.acc_y_g) || 0, az = Number(m.sample.acc_z_g) || 0;
      const mag = Math.sqrt(ax * ax + ay * ay + az * az);
      const dev = Math.abs(mag - 1);   // 合加速度偏离 1g 的量（静置时≈0）
      derived.motion = dev > moveG ? 'moving' : 'still';
      add(`运动：${derived.motion === 'moving' ? '正在移动' : '基本静止'}（合加速度偏离 1g 约 ${dev.toFixed(2)}g，规则 ${ruleVersion}）`, 'derived', 'motion', m.observed_at, m.age_ms);
      add(`最近运动观测：acc(${ax}, ${ay}, ${az}) g`, 'observed', 'motion', m.observed_at, m.age_ms);
    } else {
      derived.motion = 'unknown';
      add('运动：状态未知（数据陈旧或缺失）', 'derived', 'motion', m ? m.observed_at : null, m ? m.age_ms : null);
    }

    // ---- 网络 ----
    const n = map.network;
    if (n && n.status === 'success' && n.age_ms != null && n.age_ms <= win.network) {
      derived.network = 'online';
      add(`网络：在线（rssi ${n.sample && n.sample.rssi != null ? n.sample.rssi : '—'} dBm，${fmtAge(n.age_ms)}前）`, 'derived', 'network', n.observed_at, n.age_ms);
    } else {
      derived.network = 'unknown';
      add('网络：状态未知（数据陈旧或缺失）', 'derived', 'network', n ? n.observed_at : null, n ? n.age_ms : null);
    }

    // ---- 位置（陈旧/缺失绝不冒充当前）----
    const p = map.position;
    let posStatus;
    if (!p || p.status === 'not_attempted' || p.status === 'failed' || p.status === 'missing') posStatus = 'missing';
    else if (p.status === 'no_fix') posStatus = 'no_fix';
    else if (p.status === 'stale') posStatus = 'stale';
    else if (p.status === 'success') posStatus = (p.age_ms != null && p.age_ms <= win.position) ? 'current' : 'stale';
    else posStatus = 'missing';
    derived.position = posStatus;
    const lastFix = p && p.last_fix ? p.last_fix : null;
    if (posStatus === 'current' && p && p.sample) {
      add(`当前位置：${p.sample.lat}, ${p.sample.lon}${p.sample.label ? '（' + p.sample.label + '）' : ''}（观测于 ${fmtAge(p.age_ms)}前，最新）`, 'derived', 'position', p.observed_at, p.age_ms);
      add(`原始位置观测：${p.sample.lat}, ${p.sample.lon}`, 'observed', 'position', p.observed_at, p.age_ms);
    } else {
      const oldSample = (p && p.sample) ? p.sample : (lastFix && lastFix.sample ? lastFix.sample : null);
      const oldObservedAt = (p && p.sample) ? p.observed_at : (lastFix ? lastFix.observed_at : null);
      if (oldSample) {
        const age = oldObservedAt != null ? Math.max(0, now() - oldObservedAt) : null;
        add(`上次有效位置：${oldSample.lat}, ${oldSample.lon}（观测于 ${fmtAge(age)}前）——不是当前位置`, 'derived', 'position', oldObservedAt, age);
      } else {
        add('无有效位置（不补造坐标）', 'derived', 'position', null, null);
      }
      pending.push({ question: '位置不是最新/无有效位置，是否重新定位或上报位置？', reason: 'position=' + posStatus, needs: 'position' });
    }

    // ---- 画面（遮挡≠危险）----
    derived.camera = input.camera === 'blocked' ? 'blocked' : (input.camera === 'ok' ? 'ok' : 'unknown');
    if (derived.camera === 'blocked') {
      add('画面不可用（可能被遮挡）；本系统不对环境作任何评判', 'derived', 'camera', input.cameraObservedAt != null ? input.cameraObservedAt : null, null);
      pending.push({ question: '画面可能被遮挡，是否重拍一张？', reason: 'camera=blocked', needs: 'camera' });
    } else if (derived.camera === 'ok') {
      add('画面可用', 'derived', 'camera', input.cameraObservedAt != null ? input.cameraObservedAt : null, null);
    } else {
      add('画面状态未知（无视觉记录）', 'derived', 'camera', null, null);
    }

    if (derived.motion === 'unknown') pending.push({ question: '运动状态未知（数据陈旧/缺失），是否重新采集？', reason: 'motion=unknown', needs: 'motion' });

    if (derived.motion === 'moving' && posStatus === 'stale') {
      conflicts.push({ type: 'moving_with_stale_position', detail: `运动显示在移动，但位置已陈旧（约 ${Math.round(((p && p.age_ms) || 0) / 1000)} 秒未更新）` });
    }

    return { rule_version: ruleVersion, generated_at: now(), observations, derived, known_facts: known, pending, conflicts };
  }

  return { buildContext, ruleVersion };
}

module.exports = { createContextEngine, DEFAULT_WINDOWS };
