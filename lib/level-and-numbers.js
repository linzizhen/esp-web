'use strict';
/**
 * 数值/电平工具（从 server.js 抽取的纯函数，行为不变）。
 */

/** 电平累加器 → 对外字段（保留既有字段名，前端与测试依赖）。 */
function finishLevelAcc(acc) {
  const out = { peak: 0, rms: 0, silent_hint: null, zero_ratio: null };
  if (!acc.n) return out;
  out.peak = acc.peak;
  out.peak_dbfs = acc.peak > 0 ? Math.round(20 * Math.log10(acc.peak / 32768) * 10) / 10 : null;
  out.rms = Math.round(Math.sqrt(acc.sum / acc.n));
  out.rms_dbfs = out.rms > 0 ? Math.round(20 * Math.log10(out.rms / 32768) * 10) / 10 : null;
  out.zero_ratio = Math.round((acc.zeros / acc.n) * 1000) / 1000;
  // 峰值 <= -40 dBFS（约 328）视为基本无声；仅作提示，最终 stage 由前端判定
  out.silent_hint = acc.peak < 328;
  return out;
}

/** 组装一组「允许出现的数字」：证据里的数值（含四舍五入与多位小数形式）+ 模板文本中的数值。
 *  用于校验模型回复没有编造数字。 */
function buildAllowedNumbers(evidence, extraTexts, collectEvidenceNumbers) {
  const raw = [];
  if (typeof collectEvidenceNumbers === 'function') collectEvidenceNumbers(evidence, raw, null);
  for (const t of (extraTexts || [])) {
    const ms = String(t).match(/-?\d+(?:\.\d+)?/g);
    if (ms) for (const m of ms) raw.push({ v: Number(m), key: null });
  }
  const allowed = [];
  for (const { v, key } of raw) {
    if (!Number.isFinite(v)) continue;
    allowed.push(v, Math.round(v));
    for (let d = 0; d <= 4; d++) allowed.push(Number(v.toFixed(d)));
    if (key && /(^|_)ms$/.test(key)) {          // age_ms 等：模板话术里的"秒"由它换算而来
      allowed.push(Math.round(v / 1000));
      allowed.push(Number((v / 1000).toFixed(1)));
    }
  }
  return allowed;
}

module.exports = { finishLevelAcc, buildAllowedNumbers };
