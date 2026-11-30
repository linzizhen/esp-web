#!/usr/bin/env node
/** 第 13 周：能力目录（单元） */
'use strict';
const fs = require('node:fs'); const path = require('node:path');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
let lib; try { lib = require('../lib/capabilities.js'); } catch (e) { console.error('\n✗ 无法加载 lib/capabilities.js：' + e.message + '\n'); process.exit(1); }
const { createCapabilities } = lib;
console.log('\n— ① 目录与分类 —');
{
  const c = createCapabilities();
  const list = c.list();
  ok(list.length >= 12, '能力项 >= 12', String(list.length));
  ok(list.every((x) => ['device', 'edge_host', 'cloud'].includes(x.runsOn)), '每项有合法 runsOn');
  ok(list.some((x) => x.runsOn === 'device') && list.some((x) => x.runsOn === 'edge_host') && list.some((x) => x.runsOn === 'cloud'), '三类运行位置都有');
  ok(list.filter((x) => x.requiresNetwork).every((x) => x.runsOn === 'cloud'), '需联网的都是 cloud');
  const g = c.groups();
  ok(Array.isArray(g.device) && Array.isArray(g.edge_host) && Array.isArray(g.cloud), 'groups 三分组');
}
console.log('\n— ② 离线模式：云端不可用，本地可用 —');
{
  const c = createCapabilities();
  ok(c.isOffline() === false, '默认在线');
  c.setOffline(true);
  const list = c.list();
  ok(list.filter((x) => x.runsOn === 'cloud').every((x) => x.available === false), '★ 离线时云端全部不可用');
  ok(list.filter((x) => x.runsOn === 'device').every((x) => x.available === true), '离线时设备端仍可用');
  ok(list.filter((x) => x.runsOn === 'edge_host').every((x) => x.available === true), '★ 离线时边缘主机仍可用');
  const cloud = list.find((x) => x.runsOn === 'cloud');
  ok(/降级/.test(cloud.statusNote), '云端项提示已降级', cloud.statusNote);
  c.setOffline(false);
  ok(c.list().filter((x) => x.runsOn === 'cloud').every((x) => x.available === true), '恢复在线后云端可用');
}
console.log('\n— ③ 真实可达性：云端不可达则降级 —');
{
  const c = createCapabilities();
  const list = c.list({ cloudReachable: false });
  ok(list.filter((x) => x.runsOn === 'cloud').every((x) => x.available === false), '★ 云端不可达 → cloud 不可用');
  ok(list.filter((x) => x.runsOn === 'edge_host').every((x) => x.available === true), '边缘主机仍可用');
  ok(/不可达/.test(list.find((x) => x.runsOn === 'cloud').statusNote), '提示「当前不可达」');
}
fs.rmSync(path.join(__dirname, '.tmp-none'), { force: true });
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
