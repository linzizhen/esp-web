#!/usr/bin/env node
/** 第 10 周：多源状态前端契约（读源码/HTML/CSS，不起服务） */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };

console.log('\n— ① 页面与导航 —');
for (const id of ['sourcesTag', 'sourcesNote', 'sourcesGrid', 'btnSrcFreshFix', 'btnSrcNoFix', 'btnSrcOldFix', 'srcReplayNote']) ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
ok(/data-page="sources"/.test(html), '有「多源」页（data-page=sources）');
ok(/href="#sources"/.test(html), '导航有 #sources 入口');

console.log('\n— ② 前端接线 —');
ok(/\/api\/sources['"]/.test(app), '调用 /api/sources');
ok(/\/api\/sources\/observe/.test(app), '调用 /api/sources/observe（回放注入）');
ok(/function loadSources/.test(app) && /function renderSources/.test(app), '有 loadSources / renderSources');
ok(/'sources'/.test(app) && /name === 'sources'/.test(app), '页面路由包含 sources');
ok(/last_fix/.test(app), '展示 last_fix（上次有效位置）');

console.log('\n— ③ 语义与状态 —');
ok(/无有效解/.test(app) && /陈旧/.test(app) && /未尝试/.test(app), '状态文案含 无有效解/陈旧/未尝试');
ok(/不补造坐标/.test(app) || /不补造/.test(html), '明示「不补造坐标」');
ok(/观测时间/.test(html) && /接收时间/.test(html), '页面说明观测时间与接收时间');
ok(/网络在线/.test(app) && /位置未更新/.test(app), '有「网络在线但位置未更新」对比提示');

console.log('\n— ④ 样式与版本 —');
ok(/\.src-grid/.test(css) && /\.src-card/.test(css) && /\.src-lastfix/.test(css), 'style.css 定义多源卡片样式');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0);
const sv = Number((/style\.css\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 54, 'app.js 版本 >= 54', String(av));
ok(sv >= 20, 'style.css 版本 >= 20', String(sv));

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
