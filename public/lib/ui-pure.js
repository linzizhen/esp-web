/* 前端纯函数（无 DOM / 无网络）：可直接被 Node 单测。
 * 由 public/app.js 引用；浏览器通过 <script src="/lib/ui-pure.js"> 在 app.js 之前加载。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;   // Node（测试）
  root.UIPure = api;                                                      // 浏览器
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** 摄像头 errno → 人话。未知或空输入原样返回。 */
  function camErrorText(raw) {
    if (!raw) return '';
    const m = /0x([0-9a-f]+)/i.exec(raw);
    const code = m ? parseInt(m[1], 16) : null;
    const known = {
      0x101: 'ESP_ERR_NO_MEM（内存不足，常见原因是 PSRAM 未开启）',
      0x102: 'ESP_ERR_INVALID_ARG（参数不被接受）',
      0x103: 'ESP_ERR_INVALID_STATE（状态非法，通常是此前初始化已失败）',
      0x104: 'ESP_ERR_INVALID_SIZE（帧缓冲尺寸不符，检查 JPEG 缓冲配置）',
      0x105: 'ESP_ERR_NOT_FOUND（sensor 没有应答，查排线/供电）',
      0x106: 'ESP_ERR_NOT_SUPPORTED（探测不到已知型号：排线接触不良，或模组型号不被固件支持）',
      0x107: 'ESP_ERR_TIMEOUT（超时，SCCB 无应答或总线被占）',
      0x108: 'ESP_ERR_INVALID_RESPONSE（SCCB 读回的型号值不合法，多为接触不良）',
    };
    const why = code != null && known[code] ? known[code] : null;
    return why ? `${raw} —— ${why}` : raw;
  }

  /** 有没有可用的录音输入设备；没有时给出可操作的原因说明。 */
  function voiceMicVerdict(devices) {
    const list = Array.isArray(devices) ? devices : [];
    const inputs = list.filter((d) => d && d.kind === 'audioinput');
    if (inputs.length > 0) return { ok: true, count: inputs.length };
    return {
      ok: false,
      count: 0,
      error: 'no_input_device',
      reason: '本机没有可用的录音设备（麦克风）：识别靠麦克风收听扬声器播放出来的录音，'
        + '没有麦克风就收不到任何声音。请插上麦克风或耳麦后点「重新识别这段录音」；'
        + '不方便接设备时，直接用下方文字输入同一句话，任务照样能完成。',
    };
  }

  return { camErrorText, voiceMicVerdict };
});
