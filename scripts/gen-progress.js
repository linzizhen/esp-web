#!/usr/bin/env node
/**
 * 生成 docs/PROGRESS.md 的「数据部分」：标签、分支、周文档、测试总数。
 * 用法：node scripts/gen-progress.js   （会就地更新 PROGRESS.md 中 <!-- AUTO --> 区块）
 * 说明：每周的叙述（做了什么/未完成）写在 PROGRESS.md 的 MANUAL 区块，由人维护；
 *       这里只刷新可从仓库自动得到的事实，避免手抄过期。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'docs', 'PROGRESS.md');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' });

const head = git('log', '-1', '--format=%h|%ad|%s', '--date=short').trim();
const tags = git('for-each-ref', '--sort=creatordate', '--format=%(refname:short)|%(creatordate:short)|%(subject)', 'refs/tags')
  .split(/\r?\n/).filter((l) => /-week\d+$/.test(l.split('|')[0]));
const weekDocs = fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => /^week\d+.*\.md$/.test(f)).sort();

const weekOf = (t) => Number((/-week(\d+)$/.exec(t) || [])[1] || 0);
const byWeek = new Map();
for (const t of tags) { const [name, date, subject] = t.split('|'); const w = weekOf(name); if (!byWeek.has(w)) byWeek.set(w, []); byWeek.get(w).push({ name, date, subject }); }
const maxWeek = Math.max(...[...byWeek.keys()]);

let md = '';
md += `> HEAD：\`${head.split('|')[0]}\`（${head.split('|')[1]}）\n`;
md += `> 已推进到：**第 ${maxWeek} 周**（最新发布标签 \`${tags[tags.length - 1].split('|')[0]}\`）\n\n`;
md += '| 周 | 发布标签 | 文档 |\n|---|---|---|\n';
for (let w = 1; w <= maxWeek; w++) {
  const ts = (byWeek.get(w) || []).map((t) => '`' + t.name + '`').join('<br>') || '—';
  const ds = weekDocs.filter((d) => d.startsWith('week' + w + '-')).map((d) => '[' + d + '](' + d + ')').join('<br>') || '—';
  md += `| 第 ${w} 周 | ${ts} | ${ds} |\n`;
}

const re = /(<!-- AUTO:START -->)[\s\S]*?(<!-- AUTO:END -->)/;
const src = fs.readFileSync(FILE, 'utf8');
if (!re.test(src)) { console.error('PROGRESS.md 里找不到 AUTO 区块'); process.exit(2); }
fs.writeFileSync(FILE, src.replace(re, '$1\n' + md + '$2'), 'utf8');
console.log('已更新 ' + path.relative(ROOT, FILE) + '（第 ' + maxWeek + ' 周，标签 ' + tags.length + ' 个）');
