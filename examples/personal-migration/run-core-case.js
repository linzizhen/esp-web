#!/usr/bin/env node
/**
 * 第 17 周：个人项目迁移的核心用例（参考接口上运行，不依赖硬件）。
 *
 * 用法：
 *   node examples/personal-migration/run-core-case.js                       # 默认只读本机，不写任何文件
 *   node examples/personal-migration/run-core-case.js --base http://127.0.0.1:8080 --cycles 5
 *   node examples/personal-migration/run-core-case.js --write-observation   # 把观测写入 <本地数据目录> 的独立文件
 *
 * 它做的事：迁移来的「来源状态 + 陈旧判定」模块（lib/source-status.js 的副本）+ 一个新的输入源
 * （HTTP 数据接口），跑 5 个周期，输出派生状态。位置源在本机无 GNSS 时明确为「未尝试」，
 * 绝不编造坐标。
 */
'use strict';
const path = require('node:path');
const { createHttpSource } = require('./http-source.js');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes('--' + name);

(async () => {
  const base = arg('base', 'http://127.0.0.1:8080');
  const cycles = Number(arg('cycles', 5));
  const src = await createHttpSource({ base, timeoutMs: 3000 });
  const { state } = await src.start();
  for (let i = 0; i < cycles; i++) {
    const r = await src.poll(state);
    if (!r.ok) { console.log(`cycle ${i}: 失败 ${r.error}（已记录，不伪造数据）`); }
    await new Promise((res) => setTimeout(res, 300));
  }
  const end = await src.stop();
  const rows = state.list().map((s) => ({ 来源: s.source, 状态: s.status, 观测时间: s.observed_at, 接收时间: s.received_at, 年龄ms: s.age_ms, 样本: JSON.stringify(s.sample) }));
  console.table(rows);
  console.log('轮询次数: ' + end.polls + '，错误次数: ' + end.errors + '，最近结果: ' + JSON.stringify(end.last));

  if (flag('write-observation')) {
    const dir = path.join(process.cwd(), '.personal-observations');
    const file = path.join(dir, 'observations.ndjson');
    const fs = require('node:fs');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), base, sources: state.list() }) + '\n');
    console.log('已写入 ' + file);
  } else {
    console.log('（未写文件；加 --write-observation 才会写入独立数据目录）');
  }
  process.exit(end.errors && cycles ? 0 : 0);
})().catch((e) => { console.error('运行失败：' + (e && e.message)); process.exit(2); });
