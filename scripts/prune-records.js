#!/usr/bin/env node
/**
 * 旧「旋转 records」精简（默认 DRY-RUN，只有显式 --apply 才删除）。
 *
 *   node scripts/prune-records.js --days 30            # 预览（默认 dry-run）
 *   node scripts/prune-records.js --days 30 --apply    # 执行删除
 *
 * 安全约束：
 *   · 只匹配 data/records.<YYYY-MM-DDTHH-MM-SS>.ndjson 这类「旋转记录」；
 *   · 绝不删除活动文件 data/records.ndjson；
 *   · 绝不删除 .bak / 子目录（snapshots/voice/sources/...）；
 *   · --days < 1 拒绝；按文件名内的时间（缺失时用 mtime）判断年龄；
 *   · --apply 时写一份 manifest 到 data/prune-manifests/（被 gitignore），便于追溯。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const di = args.indexOf('--days');
const days = di >= 0 ? Number(args[di + 1]) : 30;
if (!Number.isFinite(days) || days < 1) { console.error('用法：--days <正整数> [--apply]'); process.exit(2); }

const RE = /^records\.(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})\.ndjson$/;
const now = Date.now();
const cutoffMs = days * 86400000;

function ageDays(name, abs) {
  const m = RE.exec(name);
  if (m) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (Number.isFinite(t)) return (now - t) / 86400000;
  }
  try { return (now - fs.statSync(abs).mtimeMs) / 86400000; } catch (_) { return 0; }
}

const files = fs.readdirSync(dataDir).filter((f) => RE.test(f));
const cand = [];
for (const f of files) {
  const abs = path.join(dataDir, f);
  const st = fs.statSync(abs);
  const age = ageDays(f, abs);
  if (age > days) cand.push({ file: f, mb: +(st.size / 1048576).toFixed(1), age_days: +age.toFixed(1) });
}
cand.sort((a, b) => b.age_days - a.age_days);

let total = 0; for (const c of cand) total += c.mb;
console.log((apply ? '[APPLY] ' : '[DRY-RUN] ') + `保留最近 ${days} 天；候选删除 ${cand.length} 个文件，共 ${total.toFixed(1)} MB`);
for (const c of cand) console.log(`  - ${c.file}  ${c.mb} MB  (${c.age_days} 天前)`);

if (!cand.length) { console.log('没有超过阈值的历史记录需要删除。'); process.exit(0); }
if (!apply) { console.log('未删除任何文件。确认后执行：node scripts/prune-records.js --days ' + days + ' --apply'); process.exit(0); }

const manifestDir = path.join(dataDir, 'prune-manifests');
fs.mkdirSync(manifestDir, { recursive: true });
let removed = 0;
for (const c of cand) { try { fs.unlinkSync(path.join(dataDir, c.file)); removed++; } catch (e) { console.error('删除失败 ' + c.file + '：' + e.message); } }
const manifest = { at: new Date().toISOString(), days, files: cand, freed_mb: +total.toFixed(1), removed };
fs.writeFileSync(path.join(manifestDir, `prune-${Date.now()}.json`), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`已删除 ${removed}/${cand.length} 个文件，释放 ${total.toFixed(1)} MB（manifest 见 data/prune-manifests/）。`);
