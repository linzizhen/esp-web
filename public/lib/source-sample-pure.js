/* 多源样本的一行摘要（纯函数，无 DOM）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SourceSamplePure = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** 把某来源的样本格式化成一行文字；缺数据给占位符，不编造数值。 */
  function srcSample(src, s) {
    if (!s || !s.sample) return '—';
    const x = s.sample;
    if (src === 'motion') return `acc (${x.acc_x_g != null ? x.acc_x_g : '?'}, ${x.acc_y_g != null ? x.acc_y_g : '?'}, ${x.acc_z_g != null ? x.acc_z_g : '?'}) g`;
    if (src === 'network') return `rssi ${x.rssi != null ? x.rssi : '—'} dBm · ${x.transport || '—'}`;
    if (src === 'position') return `lat ${x.lat}, lon ${x.lon}${x.label ? ' · ' + x.label : ''}`;
    return JSON.stringify(x);
  }

  return { srcSample };
});
