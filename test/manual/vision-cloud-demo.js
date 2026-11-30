#!/usr/bin/env node
/**
 * 第 8 周：真实云端视觉模型受控验证（人工执行；需 config.local.json 的智谱 Key，不出网以外的副作用）
 *
 * 用法：node test/manual/vision-cloud-demo.js <图片1> [图片2 ...]
 *
 * 对每张图：本地可解释指标 → classifyMetrics；若可用则真调 glm-4v-flash 返回
 * label/scene/score；打印 outcome（ok/low_score/...）。不写真实 data/ 记录（用临时目录）。
 * 用途：给出「清晰图=ok、模糊图=low_score」的真实模型对照证据。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createVisionInfer } = require('../../lib/vision-infer.js');

const ROOT = path.join(__dirname, '..', '..');
const PY = process.env.ASR_VOSK_PYTHON || path.join(ROOT, '..', '.asr-venv', 'Scripts', 'python.exe');
const METRICS = path.join(ROOT, 'scripts', 'vision', 'image-metrics.py');
const TMP = path.join(os.tmpdir(), `vision-cloud-${process.pid}`); fs.mkdirSync(TMP, { recursive: true });

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.local.json'), 'utf8'));
let base = (cfg.nlEndpoint || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
const KEY = cfg.nlApiKey;
if (!KEY) { console.error('缺少 config.local.json 的 nlApiKey'); process.exit(2); }

function measure(p) {
  return new Promise((res) => execFile(PY, [METRICS, p], { timeout: 15000, windowsHide: true, maxBuffer: 2e6 }, (e, out) => {
    if (e) return res(null); try { res((JSON.parse(String(out)) || [])[0] || null); } catch (_) { res(null); }
  }));
}
async function modelClient({ model, imageB64 }) {
  const body = { model, temperature: 0.1, messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + imageB64 } },
    { type: 'text', text: '只输出 JSON：{"label":"一句话描述看到什么","scene":"室内/桌面/户外/无法判断","score":0到1}。不要多余文字。' },
  ]}] };
  const r = await fetch(base + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const raw = await r.text();
  if (r.status !== 200) return { status: r.status, text: raw };
  let c = raw; try { c = JSON.parse(raw).choices[0].message.content; } catch (_) {}
  return { status: 200, text: c };
}

(async () => {
  const files = process.argv.slice(2);
  const rows = [];
  for (const f of files) {
    if (!fs.existsSync(f)) { console.log('[跳过] 不存在', f); continue; }
    const b64 = fs.readFileSync(f).toString('base64');
    const vi = createVisionInfer({ recordsFile: path.join(TMP, 'r-nd.json'), keep: 50, enabled: true, lowScore: 0.4, timeoutMs: 15000, modelVersion: 'glm-4v-flash', measureMetrics: measure, modelClient });
    const rec = await vi.infer({ shotId: 'demo-' + path.basename(f), trigger: 'ui', imagePath: f, imageB64: b64 });
    rows.push({ 图: path.basename(f), 拉普拉斯: rec.metrics && rec.metrics.laplacian_var, 可用性: rec.usability, outcome: rec.outcome, 场景: rec.scene, 标签: rec.model_label, 分数: rec.score, 校准: rec.score_calibrated });
  }
  console.table(rows);
})();
