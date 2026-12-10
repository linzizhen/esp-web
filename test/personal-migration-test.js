#!/usr/bin/env node
/**
 * 第 17 周：个人项目迁移示例回归（不依赖硬件、不出网）
 * 锁死：迁移目录可独立 require；位置源在无设备时是 not_attempted，绝不编造坐标。
 */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
const DIR = path.join(__dirname, '..', 'examples', 'personal-migration');

console.log('\n— ① 迁移目录自包含（可整体带走）—');
for (const f of ['source-status.js', 'http-source.js', 'run-core-case.js']) ok(fs.existsSync(path.join(DIR, f)), `存在 ${f}`);
const src = fs.readFileSync(path.join(DIR, 'http-source.js'), 'utf8');
ok(/require\('\.\/source-status\.js'\)/.test(src), '只 require 迁移目录内的副本，不依赖仓库 lib/');

console.log('\n— ② 参考接口上的行为（注入假 fetch，不出网）—');
const { createHttpSource } = require(path.join(DIR, 'http-source.js'));
const realFetch = global.fetch;
global.fetch = async (url) => ({
  ok: true,
  json: async () => ({ connected: true, transport: 'serial', boardTs: 5000, fields: { acc_x_g: 0.5, rssi: -33 } }),
});
(async () => {
  const s = await createHttpSource({ base: 'http://example.test' });
  const { state } = await s.start();
  const r = await s.poll(state);
  ok(r.ok === true && r.connected === true, 'poll 成功并返回 connected');
  const list = state.list();
  const mo = list.find((x) => x.source === 'motion'), po = list.find((x) => x.source === 'position');
  ok(mo && mo.sample && mo.sample.acc_x_g === 0.5, 'motion 写入真实样本');
  ok(mo.observed_at === 5000 && mo.received_at >= 5000, '观测时间取 boardTs，接收时间另记');
  ok(po && po.status === 'not_attempted' && po.sample === null, '★ 无位置设备 → not_attempted，不编造坐标');
  global.fetch = async () => { throw new Error('network down'); };
  const bad = await s.poll(state);
  ok(bad.ok === false && /network down/.test(bad.error), '接口不可用时如实报错（不伪造数据）');
  const end = await s.stop();
  ok(end.polls === 2 && end.errors === 1, '统计轮询 2 次、错误 1 次', JSON.stringify({ polls: end.polls, errors: end.errors }));
  global.fetch = realFetch;
  console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
  process.exit(fail ? 1 : 0);
})();
