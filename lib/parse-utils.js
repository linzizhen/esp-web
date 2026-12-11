'use strict';
/**
 * 解析/帧处理的小工具（从 server.js 抽出的纯函数，行为不变）。
 * 抽取方式：原样搬移 + server.js 改为 require 本模块，每步都跑全套回归。
 */

/** key:value / key=value 行解析（传感器日志常见格式）。返回对象或 null。 */
function tryKeyValue(line) {
  // 两个排除条件，缺一不可：
  //   (?![\d.])   —— 数字必须完整匹配，防止 "12:34:56" 回溯成只吃到一个 "1"
  //   (?!\s*:\d)  —— 后面紧跟 ":数字" 的是时间戳，不是传感器值
  const re = /([A-Za-z_一-龥][\w.一-龥]*)\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\d.])(?!\s*:\d)/g;
  const out = {};
  let m;
  while ((m = re.exec(line)) !== null) {
    const v = Number(m[2]);
    if (Number.isFinite(v)) out[m[1]] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** 从 JPEG 头里取宽高（找不到返回 null）。 */
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1];
    if (m === 0xC0 || m === 0xC1 || m === 0xC2) {
      return { h: (buf[i + 5] << 8) | buf[i + 6], w: (buf[i + 7] << 8) | buf[i + 8] };
    }
    if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if (len <= 0) break;
    i += 2 + len;
  }
  return null;
}

module.exports = { tryKeyValue, jpegSize };
