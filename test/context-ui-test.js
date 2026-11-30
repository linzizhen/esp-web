#!/usr/bin/env node
/** 第 11 周：交互上下文前端契约（读源码/HTML/CSS，不起服务） */
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, e = '') => { if (c) { pass++; console.log('  ✓', m + (e ? '  -> ' + e : '')); } else { fail++; console.error('  ✗', m + (e ? '  -> ' + e : '')); } };
console.log('\n— ① 页面与导航 —');
for (const id of ['ctxTag', 'ctxNote', 'ctxObs', 'ctxDerived', 'ctxKnown', 'ctxPending', 'ctxConflicts', 'ctxRule']) ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
ok(/data-page="context"/.test(html) && /href="#context"/.test(html), '有「上下文」页与导航');
console.log('\n— ② 三层与接线 —');
ok(/\/api\/context['"]/.test(app), '调用 /api/context');
ok(/function loadContext/.test(app) && /function renderContext/.test(app), '有 loadContext / renderContext');
ok(/原始观测/.test(html) && /派生状态/.test(html) && /交互决策/.test(html), '三块：原始观测/派生状态/交互决策');
ok(/已知事实/.test(app) && /待确认/.test(app) && /冲突/.test(app), '展示 已知事实/待确认/冲突');
ok(/rule_version/.test(app) && /ctxRule/.test(app), '展示规则版本');
console.log('\n— ③ 观测/推断区分 —');
ok(/推断/.test(app) && /观测/.test(app) && /kind === 'derived'/.test(app), '明确标注 推断(derived)/观测');
ok(/非当前/.test(html), '陈旧坐标语义在页面提示中标注「非当前」');
console.log('\n— ④ 样式与版本 —');
ok(/\.ctx-grid/.test(css) && /\.ctx-col/.test(css) && /\.ctx-conflict/.test(css), 'style.css 定义上下文样式');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0); const sv = Number((/style\.css\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 56, 'app.js 版本 >= 56', String(av)); ok(sv >= 21, 'style.css 版本 >= 21', String(sv));
console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
