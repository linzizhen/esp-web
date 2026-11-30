#!/usr/bin/env node
/**
 * 仓库整理与清理（只删「可重建/临时」产物；绝不碰真实录音、抓拍、旋转记录、观测等用户资产）。
 *
 *   node scripts/clean.js            # 执行清理
 *   node scripts/clean.js --dry-run  # 只统计不删除
 *
 * 清理目标：
 *   - firmware/s3eye_imu_idf/build/（ESP-IDF 构建产物，可 npm run firmware:build 重建）
 *   - firmware/s3eye_imu_idf/sdkconfig.old
 *   - data/.asr-tmp/（临时日志/中间文件）
 *   - data/records.ndjson.bak.*（旧备份，非当前数据）
 *   - test/.test-data*（测试运行时临时 DATA_DIR）
 *   - logs/（若存在）
 * 保留：data/{records*.ndjson,snapshots,voice,sources,vision,preferences,help.ndjson} 等真实资产。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry-run');

function inside(abs) { return abs === root || abs.startsWith(root + path.sep); }
function sizeOf(p) {
  try {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
    let s = 0;
    for (const e of fs.readdirSync(p, { withFileTypes: true })) s += sizeOf(path.join(p, e.name));
    return s;
  } catch (_) { return 0; }
}
function target(p) { const abs = path.resolve(root, p); if (!inside(abs)) throw new Error('拒绝越界路径：' + abs); return abs; }

const targets = [];
// 固件构建产物
targets.push('firmware/s3eye_imu_idf/build');
targets.push('firmware/s3eye_imu_idf/sdkconfig.old');
// 临时目录
targets.push('data/.asr-tmp');
targets.push('logs');
// 旧备份
try {
  for (const f of fs.readdirSync(path.join(root, 'data'))) {
    if (/^records\.ndjson\.bak\./.test(f)) targets.push(path.join('data', f));
  }
} catch (_) {}
// 测试临时 DATA_DIR
try {
  for (const f of fs.readdirSync(path.join(root, 'test'))) {
    if (/^\.test-data/.test(f)) targets.push(path.join('test', f));
  }
} catch (_) {}

let freed = 0;
const done = [];
for (const rel of targets) {
  const abs = target(rel);
  if (!fs.existsSync(abs)) continue;
  const b = sizeOf(abs);
  if (!dry) { fs.rmSync(abs, { recursive: true, force: true }); }
  freed += b;
  done.push({ target: rel, mb: +(b / 1048576).toFixed(2) });
}

// 保留的真实数据规模（只统计，不删除）
const keepDirs = ['data/snapshots', 'data/voice', 'data/sources', 'data/vision', 'data/preferences'];
let keepBytes = 0;
for (const d of keepDirs) keepBytes += sizeOf(path.join(root, d));
try { for (const f of fs.readdirSync(path.join(root, 'data'))) if (/^records.*\.ndjson$/.test(f)) keepBytes += sizeOf(path.join(root, 'data', f)); } catch (_) {}

console.log((dry ? '[DRY-RUN] ' : '') + '已清理 ' + done.length + ' 项，释放 ' + (freed / 1048576).toFixed(1) + ' MB');
for (const d of done) console.log('  - ' + d.target + '  ' + d.mb + ' MB');
console.log('保留真实用户资产约 ' + (keepBytes / 1048576).toFixed(1) + ' MB（录音/抓拍/观测/记录，未删除）');
