'use strict';
/**
 * 统计与时序视图（从 server.js 抽出的纯函数，行为不变）。
 */

/** 中位数（忽略非数字；偶数个取中间两个的平均并四舍五入；空数组返回 null）。 */
function p50(arr) {
  const xs = arr.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2);
}

/**
 * 语音链路时序视图：把最近带 timings 的事件整理成可展示的形状。
 * 数据与计数器由调用方传入（便于单测，不依赖全局状态）。
 */
function buildVoiceTimingsView(input = {}) {
  const history = Array.isArray(input.history) ? input.history : [];
  const limit = Number.isFinite(input.limit) ? input.limit : 20;
  const rows = history.filter((e) => e && e.timings && typeof e.timings === 'object')
    .slice(-Math.max(1, Math.min(200, Number(limit) || 20)))
    .map((e) => ({
      request_id: e.request_id || null,
      audio_id: e.audio_id || null,
      stage: e.stage || null,
      at: e.at || null,
      timings: e.timings,
    }));
  return {
    ok: true,
    count: rows.length,
    recent: rows.slice().reverse(),          // 最近的排前面
    p50: {
      to_first_feedback_ms: p50(rows.map((r) => r.timings.to_first_feedback_ms)),
      to_task_done_ms: p50(rows.map((r) => r.timings.to_task_done_ms)),
    },
    inject_ms: input.injectMs != null ? input.injectMs : 0,
    cancelled_rids: Number(input.cancelledRids) || 0,
    clarify_sessions: Number(input.clarifySessions) || 0,
  };
}

module.exports = { p50, buildVoiceTimingsView };
