#!/usr/bin/env node
/** 第 13 周：目标端推理适配器（单元） */
'use strict';
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/target-infer.js'); } catch (e) { console.error('\n✗ 无法加载 lib/target-infer.js：' + e.message + '\n'); process.exit(1); }
const { createTargetInfer } = lib;
(async () => {
  console.log('\n— ① 未配置目标端 → 近端边缘主机，标注待补 —');
  {
    const ti = createTargetInfer({ measureMetrics: async () => ({ laplacian_var: 300, entropy: 7, gray_levels: 200, mean_luma: 120 }) });
    ok(ti.runner() === 'edge_host', 'runner=edge_host');
    const r = await ti.infer({ imagePath: 'x.jpg' });
    ok(r.kind === 'edge_host' && r.runner === 'edge_host', '结果 kind=edge_host', r.kind);
    ok(/待补/.test(r.note), '★ 标注「目标设备验收待补」', r.note);
    ok(r.metrics && r.metrics.laplacian_var === 300, '返回本地指标');
  }
  console.log('\n— ② 配置目标端 → target_device 真实推理 —');
  {
    const ti = createTargetInfer({ targetUrl: 'http://target.local/infer', targetClient: async ({ url }) => ({ label: '目标端标签', score: 0.9, via: url }) });
    ok(ti.runner() === 'target_device', 'runner=target_device');
    const r = await ti.infer({ imagePath: 'x.jpg' });
    ok(r.kind === 'target_device' && r.result && r.result.label === '目标端标签', '返回目标端结果');
    ok(/目标端真实推理/.test(r.note), '标注目标端真实推理');
  }
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
