'use strict';
/**
 * WAV(RIFF) 头解析（从 server.js 抽出，逻辑不变）。
 *
 * 支持两种读取方式：
 *   · 全量缓冲：parseWavHeader(buf)
 *   · 只读了前 N 字节：parseWavHeader(head, totalBytes, readAt)，
 *     缺失的块数据用 readAt(from, len) 补读（文件被截断/IO 错误时返回 null，停止遍历）。
 */

function parseWavHeader(buf, totalBytes, readAt) {
  const out = {
    ok: false, riff: null, wave: null, format: null, channels: null,
    sample_rate: null, bits: null, data_bytes: null, duration_ms: null, error: null,
  };
  if (!buf || buf.length < 12) { out.error = 'too_short'; return out; }
  out.riff = buf.toString('latin1', 0, 4);
  out.wave = buf.toString('latin1', 8, 12);
  if (out.riff !== 'RIFF') { out.error = 'not_riff'; return out; }
  if (out.wave !== 'WAVE') { out.error = 'not_wave'; return out; }
  const total = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : buf.length;
  /* 取 [from, to) 字节：完全落在 buf 内就直接切片，否则用 readAt 补读。
   * 补读失败（文件被截断 / IO 错误）返回 null，由调用处停止遍历。 */
  const need = (from, to) => {
    if (from < 0 || to < from) return null;
    if (to <= buf.length) return buf.subarray(from, to);
    if (typeof readAt !== 'function') return null;
    try {
      const b = readAt(from, to - from);
      return b && b.length === to - from ? b : null;
    } catch (_) { return null; }
  };
  let off = 12;
  let dataOff = null;
  while (off + 8 <= total) {
    const hdr = need(off, off + 8);
    if (!hdr) break;                         // 块头读不到：就此打住
    const id = hdr.toString('latin1', 0, 4);
    const size = hdr.readUInt32LE(4);
    const body = off + 8;
    if (id === 'fmt ') {
      const fb = need(body, body + 16);
      if (fb) {
        out.format = fb.readUInt16LE(0);
        out.channels = fb.readUInt16LE(2);
        out.sample_rate = fb.readUInt32LE(4);
        out.bits = fb.readUInt16LE(14);
      }
    } else if (id === 'data') {
      dataOff = body;
      // 声明长度可能大于实际文件（截断录音）：取二者较小者
      out.data_bytes = Math.min(size, Math.max(0, total - body));
      break;
    }
    if (!size) break;                        // 空块：防死循环
    off = body + size + (size % 2);          // 块按偶数字节对齐
  }
  if (out.data_bytes == null) {
    // 真的没有 data 块（或块头全读不到）：只能按最保守的 44 兜底
    out.data_bytes = Math.max(0, total - 44);
    dataOff = 44;
  }
  const bps = (out.sample_rate || 0) * (out.channels || 0) * ((out.bits || 0) / 8);
  out.duration_ms = bps > 0 ? Math.round((out.data_bytes / bps) * 1000) : null;
  out.data_offset = dataOff;
  out.ok = true;
  return out;
}

/** 构造一个最小合法 WAV 头（测试/工具用）：44 字节头 + dataBytes 个 0。 */
function buildWav({ sampleRate = 16000, channels = 1, bits = 16, dataBytes = 32000 } = {}) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'latin1');
  h.writeUInt32LE(36 + dataBytes, 4);
  h.write('WAVE', 8, 'latin1');
  h.write('fmt ', 12, 'latin1');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * channels * bits / 8, 28);
  h.writeUInt16LE(channels * bits / 8, 32);
  h.writeUInt16LE(bits, 34);
  h.write('data', 36, 'latin1');
  h.writeUInt32LE(dataBytes, 40);
  return Buffer.concat([h, Buffer.alloc(dataBytes)]);
}

module.exports = { parseWavHeader, buildWav };
