// 迁移说明：这里用的是本仓库 lib/source-status.js 的**副本**（个人项目可整体带走该模块），
// 不是直接 require 仓库里的版本 —— 迁移后应能独立运行、独立修改。
const { createSourceStatus } = require('./source-status.js');

// 个人项目的最小数据源（参考接口）：start / poll / stop
// 本项目用真实运行的 REST 接口跑核心用例；没有 GNSS/位置设备，所以位置源明确留空。
async function createHttpSource({ base, timeoutMs = 3000 }) {
  let last = null, polls = 0, errors = 0;
  const ac = () => (typeof AbortController === 'function' ? new AbortController() : null);
  async function getJson(p) {
    const c = ac(); const timer = c ? setTimeout(() => c.abort(), timeoutMs) : null;
    try {
      const r = await fetch(base + p, c ? { signal: c.signal } : {});
      if (!r.ok) throw new Error('http_' + r.status);
      return await r.json();
    } finally { if (timer) clearTimeout(timer); }
  }
  return {
    async start() {
      const st = createSourceStatus({ staleMsBySource: { network: 10000, motion: 3000, position: 60000 } });
      return { ok: true, state: st };
    },
    async poll(state) {
      polls += 1;
      try {
        const s = await getJson('/api/state');
        const recv = Date.now();
        const obs = (typeof s.boardTs === 'number') ? s.boardTs : recv;
        state.observe({ source: 'motion', observedAt: obs, receivedAt: recv, status: 'success', sample: { acc_x_g: s.fields && s.fields.acc_x_g } });
        state.observe({ source: 'network', observedAt: obs, receivedAt: recv, status: 'success', sample: { rssi: s.fields && s.fields.rssi, transport: s.transport } });
        // 位置：本机没有 GNSS 设备 → 不发“成功”，留空而不是编造坐标
        last = { ok: true, at: recv, connected: !!s.connected };
        return last;
      } catch (e) {
        errors += 1;
        last = { ok: false, at: Date.now(), error: String(e && e.message || e) };
        return last;
      }
    },
    async stop() { return { ok: true, polls, errors, last }; },
    last: () => last,
  };
}

module.exports = { createHttpSource };
