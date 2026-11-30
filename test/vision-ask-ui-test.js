#!/usr/bin/env node
/**
 * 第 9 周：主动询问的前端静态契约（读源码 / HTML / CSS 断言，不起服务）
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');

let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ✓', m + (extra ? '  -> ' + extra : '')); } else { fail++; console.error('  ✗', m + (extra ? '  -> ' + extra : '')); } };

console.log('\n— ① 询问横幅结构 —');
for (const id of ['askBanner', 'askTitle', 'askReason', 'askNote', 'btnAskConfirm', 'btnAskIgnore']) {
  ok(new RegExp(`id="${id}"`).test(html), `页面有 #${id}`);
}
ok(html.indexOf('id="askBanner"') < html.indexOf('cam-hero'), '★ 询问横幅位于摄像头卡之前（最高优先级）');
ok(/role="alert"/.test(html) && /aria-live="assertive"/.test(html), '横幅是 alert / aria-live 断言式（醒目）');

console.log('\n— ② 前端接线 —');
ok(/\/api\/vision\/ask['"]/.test(app), '读取 /api/vision/ask');
ok(/\/api\/vision\/ask\/respond/.test(app), '提交 /api/vision/ask/respond');
ok(/\/api\/vision\/ask\/voice/.test(app), '语音应答 /api/vision/ask/voice');
ok(/loadVisionAsk/.test(app) && /renderVisionAsk/.test(app) && /respondVisionAsk/.test(app), '有加载 / 渲染 / 应答函数');
ok(/d\.ask/.test(app), '推理响应里的 ask 会被渲染');
ok(/visionAskByVoice\(text\)/.test(app), '语音文本会先尝试应答主动询问');
ok(/btnAskConfirm/.test(app) && /btnAskIgnore/.test(app), '两个按钮已绑定');

console.log('\n— ③ 样式与优先级 —');
ok(/\.ask-banner/.test(css), 'style.css 定义 .ask-banner');
ok(/\.ask-banner[^}]*accent/.test(css), '.ask-banner 使用强调色（高优先视觉）');

console.log('\n— ④ 版本 —');
const av = Number((/app\.js\?v=(\d+)/.exec(html) || [])[1] || 0);
const sv = Number((/style\.css\?v=(\d+)/.exec(html) || [])[1] || 0);
ok(av >= 53, 'app.js 版本 >= 53', String(av));
ok(sv >= 19, 'style.css 版本 >= 19', String(sv));

console.log(`\n结果：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
