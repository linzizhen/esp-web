#!/usr/bin/env node
/** 第 14 周：离线待同步前端契约 */
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
console.log('\n— ① 页面与导航 —');
for (const id of ['syncTag', 'syncNote', 'syncCounts', 'syncDropped', 'syncList', 'btnSyncEnqueueObs', 'btnSyncEnqueueCmd', 'btnSyncRetry', 'btnSyncOffline', 'btnSyncOnline']) ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
ok(/data-page="sync"/.test(html) && /href="#sync"/.test(html), '有「同步」页与导航');
console.log('\n— ② 双重状态与补传 —');
ok(/\/api\/sync\/status/.test(app) && /\/api\/outbox/.test(app), '调用同步接口');
ok(/function loadSync/.test(app) && /function renderSync/.test(app), '有 loadSync / renderSync');
ok(/本地已保存/.test(html) && /远端已接收/.test(html), '页面明示本地已保存 ≠ 远端已接收');
ok(/补传/.test(app) && /backfill/.test(app), '展示补传/backfill 与时间');
ok(/缓存满|队列满/.test(html) && /不静默/.test(html), '缓存满/丢弃不静默提示');
ok(/回环模拟|模拟远端/.test(html) || /回环模拟/.test(app), '标注模拟远端');
console.log('\n— ③ 版本 —');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 59, 'app.js 版本 >= 59', String(av));
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
