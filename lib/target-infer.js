'use strict';
/**
 * 第 13 周：目标端推理适配器（可插拔）
 *
 * - 配置 targetUrl（TARGET_INFER_URL，教师保底目标端模型/运行接口）→ kind='target_device'，真实目标端推理；
 * - 未配置 → 用近端边缘主机本地指标 + 规则推理，kind='edge_host'，明确标注「目标设备验收待补」。
 * 不以模拟输出替代端侧推理验收。
 */
const { classifyMetrics } = require('./vision-infer.js');

function createTargetInfer(opts = {}) {
  const targetUrl = opts.targetUrl || process.env.TARGET_INFER_URL || '';
  const targetClient = opts.targetClient || null;
  const measureMetrics = opts.measureMetrics || null;
  const thresholds = opts.thresholds || null;
  const runner = targetUrl ? 'target_device' : 'edge_host';

  async function infer(input = {}) {
    if (targetUrl && targetClient) {
      const r = await targetClient({ url: targetUrl, imagePath: input.imagePath, imageB64: input.imageB64 });
      return { kind: 'target_device', runner: 'target_device', label: '目标端推理', result: r, note: '目标端真实推理接入' };
    }
    const m = measureMetrics ? await measureMetrics(input.imagePath) : null;
    const cls = m ? classifyMetrics(m, thresholds) : { usability: 'unknown', reason: '本地指标不可用' };
    return {
      kind: 'edge_host', runner: 'edge_host', label: '近端边缘主机本地推理',
      usability: cls.usability, usability_reason: cls.reason, metrics: m,
      note: '近端边缘验证，目标设备验收待补（未配置 TARGET_INFER_URL；不以模拟输出替代端侧验收）',
    };
  }
  return { runner: () => runner, infer };
}

module.exports = { createTargetInfer };
