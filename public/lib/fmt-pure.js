/* 纯格式化工具（无 DOM、无网络）：供 app.js 与 Node 测试共用。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;   // Node（测试）
  root.FmtPure = api;                                                     // 浏览器
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** HTML 转义（用于把数据拼进 innerHTML）。 */
  const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const pad2 = (n) => String(n).padStart(2, '0');

  /** 本地时钟 HH:MM:SS.mmm。 */
  function fmtClock(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  }

  /** 数值的紧凑显示（大数/极小数用指数，按量级选小数位）。 */
  function fmtNum(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
    const a = Math.abs(v);
    if (a !== 0 && (a < 0.01 || a >= 100000)) return v.toExponential(2);
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(a < 10 ? 2 : a < 100 ? 1 : 0);
  }

  /** 坐标轴刻度：按跨度决定小数位，并把 "-0.00" 规整成 "0.00"。 */
  function fmtAxis(v, span) {
    if (!Number.isFinite(v)) return '';
    const s = Math.abs(span);
    const d = s >= 10 ? 0 : s >= 1 ? 1 : s >= 0.1 ? 2 : s >= 0.01 ? 3 : 4;
    let out = v.toFixed(d);
    if (/^-0(\.0+)?$/.test(out)) out = out.slice(1);
    return out;
  }

  /** 相对时间（刚刚 / N 分钟前 / N 小时前 / N 天前）；未来时间返回空串。 */
  function agoText(ts, nowMs) {
    const ms = (Number.isFinite(nowMs) ? nowMs : Date.now()) - Number(ts);
    if (!Number.isFinite(ms) || ms < 0) return '';
    const m = Math.floor(ms / 60000);
    if (m < 1) return '刚刚';
    if (m < 60) return `${m} 分钟前`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} 小时前`;
    return `${Math.floor(h / 24)} 天前`;
  }

  return { escHtml, fmtClock, fmtNum, fmtAxis, agoText };
});
