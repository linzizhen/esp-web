/* 语音事件行的纯逻辑：把一条事件记录整理成 {cls,text,t,key}。
 * 依赖通过参数传入（时钟格式化 / 转义 / 文案表），便于独立测试。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.VoiceEventPure = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FAIL_KEYS = ['asr_failed', 'silent', 'timeout', 'local_asr_empty', 'local_asr_error', 'serial_rx_error'];

  /**
   * @param {object} e 事件记录（状态快照或事件流水）
   * @param {object} deps { textOf(key), fmtClock(ts), escHtml(s) }
   */
  function voiceEventRow(e, deps) {
    const d = deps || {};
    const fmtClock = d.fmtClock || ((ts) => String(ts));
    const escHtml = d.escHtml || ((s) => String(s));
    const textOf = d.textOf || ((k) => k);

    const t = e.at || e.updated_at ? fmtClock(e.at || e.updated_at) : '—';
    // 目录里的记录有两种形状：状态快照（有 stage/status）与事件流水（只有 ev），
    // 两种都要能查到中文，否则事件流水全部退化成「未知事件」。
    const key = e.stage || e.status || e.ev;
    const label = textOf(key) || key || '未知事件';
    const extra = [];
    if (e.transcript) extra.push(`「${e.transcript}」`);
    else if (typeof e.detail === 'string' && e.detail) extra.push(`「${e.detail}」`);
    if (e.reply) extra.push(`intent=${e.intent || '—'} · ${e.reply}`);
    if (e.reason) extra.push(e.reason);
    if (e.audio_id) extra.push(e.audio_id);
    const cls = FAIL_KEYS.includes(key) ? 'fail' : '';
    return { cls, text: `${escHtml(label)}` + (extra.length ? ' · ' + escHtml(extra.join(' · ')) : ''), t, key };
  }

  return { voiceEventRow, FAIL_KEYS };
});
