#!/usr/bin/env node
/**
 * 第 16 周：形成性测试指标计算器（读取真人观察记录 → 计算指标）
 *
 * 用法：
 *   node scripts/week16-metrics.js --template                 # 打印空白观察记录模板
 *   node scripts/week16-metrics.js records.json               # 计算指标（JSON 输出 + 摘要）
 *
 * 观察记录格式：
 * {
 *   "study": { "label": "同伴测试/第16周", "participants": 0, "consent": "自愿成年同伴", "note": "" },
 *   "attempts": [
 *     { "participant":"P1", "task":"T1", "attempt":1, "success":true, "seconds":12.3,
 *       "understood":true, "false_trigger":false, "recovered":null, "notes":"..." }
 *   ]
 * }
 *
 * 纪律：不补造参与者/数据；样本为 0 时明确「不可计算、不得外推」；保留失败尝试。
 */
'use strict';
const fs = require('node:fs');

const TASKS = [
  { id: 'T1', name: '画面不可用 → 看到主动询问 → 点「重拍」' },
  { id: 'T2', name: '点「忽略/这次不用提醒」→ 同事件不再弹' },
  { id: 'T3', name: '到偏好页恢复默认 → 同事件重新提醒' },
  { id: 'T4', name: '断网入队 → 页面显示「本地已保存/待发送」→ 恢复后补传' },
];

function template() {
  return {
    study: { label: '同伴测试（待填写）', participants: 0, consent: '自愿成年同伴，未采集行踪/面孔/健康', note: '未开展时不得补造' },
    tasks: TASKS,
    attempts: [],
  };
}

function compute(rec) {
  const study = rec.study || {};
  const attempts = Array.isArray(rec.attempts) ? rec.attempts : [];
  const participants = Number.isFinite(study.participants) ? study.participants : 0;
  const out = { generated_at: new Date().toISOString(), study: { label: study.label || '', participants, consent: study.consent || '' }, sample: { participants, attempts: attempts.length } };
  if (!attempts.length || participants <= 0) {
    out.status = 'NO_SAMPLE';
    out.note = '样本数为 0：不计算指标、不得外推，也不得以「满意评价」替代任务成功证据。';
    return out;
  }
  const byTask = {};
  for (const t of TASKS) byTask[t.id] = { attempts: 0, success: 0, fail: 0, understood: 0, false_trigger: 0, recovered: 0, errors: 0, seconds: [] };
  let secs = [];
  for (const a of attempts) {
    const b = byTask[a.task] || (byTask[a.task] = { attempts: 0, success: 0, fail: 0, understood: 0, false_trigger: 0, recovered: 0, errors: 0, seconds: [] });
    b.attempts++;
    if (a.success) b.success++; else { b.fail++; }
    if (a.understood) b.understood++;
    if (a.false_trigger) b.false_trigger++;
    if (a.recovered === true) b.recovered++;
    if (a.success === false) b.errors++;
    if (Number.isFinite(a.seconds)) { b.seconds.push(a.seconds); secs.push(a.seconds); }
  }
  const rate = (x, n) => n > 0 ? +(x / n).toFixed(3) : null;
  const median = (arr) => { if (!arr.length) return null; const s = arr.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : +(((s[m - 1] + s[m]) / 2).toFixed(2)); };
  out.metrics = {
    completion_rate: rate(attempts.filter((a) => a.success).length, attempts.length),
    understanding_rate: rate(attempts.filter((a) => a.understood).length, attempts.length),
    false_trigger_rate: rate(attempts.filter((a) => a.false_trigger).length, attempts.length),
    recovery_success_rate: rate(attempts.filter((a) => a.recovered === true).length, attempts.filter((a) => a.success === false).length),
    wait_seconds_median: median(secs),
    failures_retained: attempts.filter((a) => !a.success).length,
  };
  out.by_task = byTask;
  out.status = 'OK';
  out.caveats = [
    '小样本（' + participants + ' 名同伴），仅形成性参考，不外推。',
    '同伴测试结论不得外推到儿童或老人群体。',
    '「满意评价」不能替代任务成功证据；失败尝试全部保留。',
  ];
  return out;
}

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg || arg === '--template') { console.log(JSON.stringify(template(), null, 2)); process.exit(0); }
  let rec; try { rec = JSON.parse(fs.readFileSync(arg, 'utf8')); } catch (e) { console.error('读取失败：' + e.message); process.exit(2); }
  const out = compute(rec);
  console.log(JSON.stringify(out, null, 2));
}

module.exports = { compute, template, TASKS };
