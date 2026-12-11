/* 绘图用纯数学/查找函数（无 DOM、无全局状态）。
 * 注意：decimateIdx 依赖 app.js 里的复用缓冲 DEC_BUF，暂不迁移。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;   // Node（测试）
  root.ChartPure = api;                                                   // 浏览器
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** 滑动平均（窗口 n）。 */
  function smooth(data, n) {
    const out = new Array(data.length);
    let sum = 0, cnt = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i]; cnt++;
      if (i >= n) { sum -= data[i - n]; cnt--; }
      out[i] = sum / cnt;
    }
    return out;
  }

  /** 在按时间升序的点数组中，找第一个 t >= target 的下标（二分）。 */
  function lowerBoundByTime(pts, target) {
    let lo = 0, hi = pts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].t < target) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  return { smooth, lowerBoundByTime };
});
