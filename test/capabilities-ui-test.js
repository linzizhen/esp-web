#!/usr/bin/env node
/** 第 13 周：运行位置与能力前端契约 */
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
console.log('\n— ① 页面与导航 —');
for (const id of ['capsTag', 'capsNote', 'capsDevice', 'capsEdge', 'capsCloud', 'btnCapsOffline', 'btnCapsOnline', 'btnTargetInfer', 'targetInferResult']) ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
ok(/data-page="caps"/.test(html) && /href="#caps"/.test(html), '有「能力」页与导航');
console.log('\n— ② 运行位置与接口 —');
ok(/设备端/.test(html) && /近端边缘主机/.test(html) && /云端/.test(html), '三栏运行位置');
ok(/\/api\/capabilities/.test(app) && /\/api\/capabilities\/mode/.test(app), '调用能力接口');
ok(/\/api\/target-infer/.test(app), '调用目标端推理接口');
ok(/function loadCaps/.test(app) && /function renderCaps/.test(app), '有 loadCaps / renderCaps');
console.log('\n— ③ 断网与待补提示 —');
ok(/模拟断网/.test(html) && /恢复联网/.test(html), '有断网/联网按钮');
ok(/目标设备验收待补/.test(html), '页面明示「目标设备验收待补」');
ok(/不以电脑推理冒充端侧验收/.test(html), '明示不冒充端侧验收');
console.log('\n— ④ 版本 —');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0); const sv = Number((/style\.css\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 58, 'app.js 版本 >= 58', String(av)); ok(sv >= 23, 'style.css 版本 >= 23', String(sv));
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
