#!/usr/bin/env node
/** 第 12 周：用户偏好前端契约（读源码/HTML/CSS，不起服务） */
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
console.log('\n— ① 页面与导航 —');
for (const id of ['prefsTag', 'prefsNote', 'prefsMuted', 'prefsVersions', 'prefsStats', 'prefEventKey', 'prefDecision', 'prefTtl', 'btnPrefApply', 'btnPrefReset', 'btnPrefRollback', 'prefResult']) ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
ok(/data-page="prefs"/.test(html) && /href="#prefs"/.test(html), '有「偏好」页与导航');
console.log('\n— ② 接线与动作 —');
ok(/\/api\/preferences['"]/.test(app) && /\/api\/preferences\/feedback/.test(app), '调用 /api/preferences*');
ok(/function loadPrefs/.test(app) && /function renderPrefs/.test(app), '有 loadPrefs / renderPrefs');
ok(/恢复默认/.test(html) && /回退上一版/.test(html), '有「恢复默认 / 回退上一版」按钮');
ok(/ignore/.test(html) && /confirm/.test(html) && /correct/.test(html) && /later/.test(html), '五类反馈里的四类可选（restore 由按钮）');
ok(/非在线训练|自动学习/.test(html), '明示「非在线训练/自动学习」');
console.log('\n— ③ 版本与统计 —');
ok(/versions/.test(app) && /version/.test(app), '展示版本');
ok(/suppressedHits|checks|feedback/.test(app), '展示统计（静默命中/次数）');
console.log('\n— ④ 样式与版本 —');
ok(/\.pref-input/.test(css) && /\.pref-form/.test(css), 'style.css 定义偏好表单样式');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0); const sv = Number((/style\.css\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 57, 'app.js 版本 >= 57', String(av)); ok(sv >= 22, 'style.css 版本 >= 22', String(sv));
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
