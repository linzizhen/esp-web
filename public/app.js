/* =====================================================================
   ESP32-S3-EYE 三轴传感器监控 —— 前端
   只渲染后端推送的【真实】数据：
     · 实时     → 正常显示
     · 停采     → 保留旧值/旧时间，提示「未更新」
     · 拔出/释放 → 立即清空，不显示任何数值
   页面不写死任何传感器值。
   ===================================================================== */
(() => {
'use strict';

/* 纯函数（无 DOM/网络）来自 public/lib/ui-pure.js：浏览器先加载它，Node 测试可直接 require。 */
const { camErrorText, voiceMicVerdict } = window.UIPure;
/* 绘图纯数学（滑动平均 / 二分查找）来自 public/lib/chart-pure.js。 */
const { smooth, lowerBoundByTime } = window.ChartPure;
/* 纯格式化（HTML 转义 / 时钟 / 数字 / 相对时间）来自 public/lib/fmt-pure.js。 */
const { escHtml, fmtClock, fmtNum, fmtAxis, agoText } = window.FmtPure;
const voiceAgoText = (ts) => agoText(ts);

const $ = (id) => document.getElementById(id);

const els = {
  statusPill: $('statusPill'), statusText: $('statusText'),
  staleBadge: $('staleBadge'),
  deviceId: $('deviceId'), deviceCheck: $('deviceCheck'),
  offlineBanner: $('offlineBanner'), offlineTitle: $('offlineTitle'), offlineHint: $('offlineHint'),

  imuPanel: $('imuPanel'), imuTag: $('imuTag'), levelDot: $('levelDot'),
  levelCap: $('levelCap'), btnLevelZero: $('btnLevelZero'),

  mDeviceId: $('mDeviceId'), mMac: $('mMac'), mTransport: $('mTransport'),
  boardTime: $('boardTime'), recvTime: $('recvTime'), skew: $('skew'), lastUpdate: $('lastUpdate'),

  chartUnit: $('chartUnit'), chartRange: $('chartRange'), mainChart: $('mainChart'), chartHint: $('chartHint'),
  btnChartAC: $('btnChartAC'), btnChartPause: $('btnChartPause'), btnChartSmooth: $('btnChartSmooth'),

  portSelect: $('portSelect'), baudSelect: $('baudSelect'),
  btnConnect: $('btnConnect'), btnDisconnect: $('btnDisconnect'), btnRefresh: $('btnRefresh'),
  chkAuto: $('chkAuto'),
  rawLog: $('rawLog'), btnClearLog: $('btnClearLog'),
  btnDiag: $('btnDiag'), diagOut: $('diagOut'),
  btnProbe: $('btnProbe'), btnRecord: $('btnRecord'),

  deviceSelect: $('deviceSelect'), limitSelect: $('limitSelect'),
  btnQuery: $('btnQuery'), btnCsv: $('btnCsv'), recordsTable: $('recordsTable'),

  // 远程采集（第 2 周）
  collectMode: $('collectMode'), collectChannel: $('collectChannel'),
  collectReqId: $('collectReqId'), collectSteps: $('collectSteps'),
  collectNote: $('collectNote'), collectObs: $('collectObs'), collectSim: $('collectSim'),
  btnCollect: $('btnCollect'), btnReportToggle: $('btnReportToggle'),

  // 教学求助（第 3 周）
  helpBadge: $('helpBadge'), helpTag: $('helpTag'), helpAlert: $('helpAlert'),
  helpTitle: $('helpTitle'), helpDesc: $('helpDesc'),
  btnHelpAck: $('btnHelpAck'), btnHelpCancel: $('btnHelpCancel'), btnHelpReset: $('btnHelpReset'),
  camView: $('camView'), camPlaceholder: $('camPlaceholder'), camTag: $('camTag'),
  camStats: $('camStats'), camNote: $('camNote'),
  btnCamStart: $('btnCamStart'), btnCamStop: $('btnCamStop'), btnCamShot: $('btnCamShot'),
  btnCamRetry: $('btnCamRetry'),
  camShot: $('camShot'), camShotTag: $('camShotTag'), camShotPlaceholder: $('camShotPlaceholder'),
  camShotDownload: $('camShotDownload'), camShotInfo: $('camShotInfo'),
  camShotState: $('camShotState'), camShotList: $('camShotList'), camShotKeep: $('camShotKeep'),
  camShotReplay: $('camShotReplay'), camShotReplayText: $('camShotReplayText'), btnCamShotLive: $('btnCamShotLive'),
  // 第 8 周：视觉识别反馈
  visTag: $('visTag'), visState: $('visState'), visUsability: $('visUsability'),
  visScene: $('visScene'), visLabel: $('visLabel'), visScore: $('visScore'), visPriv: $('visPriv'),
  visHumanLabel: $('visHumanLabel'), btnVisionInfer: $('btnVisionInfer'),
  btnVisionRecapture: $('btnVisionRecapture'), btnVisionCorrect: $('btnVisionCorrect'), visList: $('visList'), visCount: $('visCount'),
  // 第 9 周：主动询问
  askBanner: $('askBanner'), askTitle: $('askTitle'), askReason: $('askReason'), askNote: $('askNote'),
  btnAskConfirm: $('btnAskConfirm'), btnAskIgnore: $('btnAskIgnore'),
  // 第 10 周：多源状态
  sourcesTag: $('sourcesTag'), sourcesNote: $('sourcesNote'), sourcesGrid: $('sourcesGrid'),
  btnSrcFreshFix: $('btnSrcFreshFix'), btnSrcNoFix: $('btnSrcNoFix'), btnSrcOldFix: $('btnSrcOldFix'), srcReplayNote: $('srcReplayNote'),
  // 第 11 周：交互上下文
  ctxTag: $('ctxTag'), ctxNote: $('ctxNote'), ctxObs: $('ctxObs'), ctxDerived: $('ctxDerived'),
  ctxKnown: $('ctxKnown'), ctxPending: $('ctxPending'), ctxConflicts: $('ctxConflicts'), ctxRule: $('ctxRule'),
  // 第 12 周：用户偏好
  prefsTag: $('prefsTag'), prefsNote: $('prefsNote'), prefsMuted: $('prefsMuted'), prefsVersions: $('prefsVersions'), prefsStats: $('prefsStats'),
  prefEventKey: $('prefEventKey'), prefDecision: $('prefDecision'), prefTtl: $('prefTtl'), btnPrefApply: $('btnPrefApply'), btnPrefReset: $('btnPrefReset'), btnPrefRollback: $('btnPrefRollback'), prefResult: $('prefResult'),
  // 第 13 周：运行位置与能力
  capsTag: $('capsTag'), capsNote: $('capsNote'), capsDevice: $('capsDevice'), capsEdge: $('capsEdge'), capsCloud: $('capsCloud'),
  btnCapsOffline: $('btnCapsOffline'), btnCapsOnline: $('btnCapsOnline'), btnTargetInfer: $('btnTargetInfer'), targetInferResult: $('targetInferResult'),
  // 第 14 周：离线待同步
  syncTag: $('syncTag'), syncNote: $('syncNote'), syncCounts: $('syncCounts'), syncDropped: $('syncDropped'), syncList: $('syncList'),
  btnSyncEnqueueObs: $('btnSyncEnqueueObs'), btnSyncEnqueueCmd: $('btnSyncEnqueueCmd'), btnSyncRetry: $('btnSyncRetry'), btnSyncOffline: $('btnSyncOffline'), btnSyncOnline: $('btnSyncOnline'),
  helpChannel: $('helpChannel'), helpId: $('helpId'), helpSteps: $('helpSteps'),
  helpNote: $('helpNote'), helpEvidence: $('helpEvidence'),
  helpHistory: $('helpHistory'), helpHistoryCount: $('helpHistoryCount'),

  // 自然语言助手（第 4 周）
  nlEngine: $('nlEngine'), nlCap: $('nlCap'), nlChat: $('nlChat'),
  nlForm: $('nlForm'), nlInput: $('nlInput'), nlSend: $('nlSend'),

  // 云端大模型自定义配置
  llmStatusTag: $('llmStatusTag'), llmSavedInfo: $('llmSavedInfo'),
  llmForm: $('llmForm'), llmEndpoint: $('llmEndpoint'), llmApiKey: $('llmApiKey'),
  llmModel: $('llmModel'), llmTimeout: $('llmTimeout'), llmReplyMode: $('llmReplyMode'),
  btnLlmTest: $('btnLlmTest'), btnLlmSave: $('btnLlmSave'), btnLlmDelete: $('btnLlmDelete'),
  btnLlmModels: $('btnLlmModels'), llmModels: $('llmModels'),
  llmMsg: $('llmMsg'),

  // 按键说话 · 语音链路（第 5 周）
  voiceBadge: $('voiceBadge'), voiceStageTag: $('voiceStageTag'),
  voiceFailure: $('voiceFailure'), voiceFailureIcon: $('voiceFailureIcon'),
  voiceFailureTitle: $('voiceFailureTitle'), voiceFailureDesc: $('voiceFailureDesc'),
  btnVoiceUseText: $('btnVoiceUseText'), voiceSegments: $('voiceSegments'),
  voiceDurText: $('voiceDurText'), voiceBytesText: $('voiceBytesText'), voiceSrcText: $('voiceSrcText'),
  btnVoiceRetry: $('btnVoiceRetry'), btnVoiceSpeak: $('btnVoiceSpeak'), btnVoiceStop: $('btnVoiceStop'),
  btnVoiceIdle: $('btnVoiceIdle'),
  voiceDownload: $('voiceDownload'), voicePlayer: $('voicePlayer'), voiceNote: $('voiceNote'),
  voiceTextTag: $('voiceTextTag'), voiceTextForm: $('voiceTextForm'),
  voiceTextInput: $('voiceTextInput'), voiceTextSend: $('voiceTextSend'),
  voiceTextResult: $('voiceTextResult'),
  voiceSrcAudio: $('voiceSrcAudio'), voiceSrcAsr: $('voiceSrcAsr'), voiceSrcTts: $('voiceSrcTts'),
  voiceAudioDir: $('voiceAudioDir'), voiceEventsFile: $('voiceEventsFile'),
  voiceHistory: $('voiceHistory'), voiceHistoryCount: $('voiceHistoryCount'),
  voiceHistBox: $('voiceHistBox'), voiceHistSummary: $('voiceHistSummary'),
  // 链路自检面板（板端在线 / 上传通道 / 板端 WiFi / 最近一次录音）
  voiceLinkTag: $('voiceLinkTag'), voiceLinkBoard: $('voiceLinkBoard'),
  voiceLinkUpload: $('voiceLinkUpload'), voiceLinkWifi: $('voiceLinkWifi'),
  voiceLinkLast: $('voiceLinkLast'),
  // 决策卡（一眼看懂：现在在不在录音 / 板端在做什么）
  vxTag: $('vxTag'), vxState: $('vxState'), vxHint: $('vxHint'),
  vxTimer: $('vxTimer'), vxDot: $('vxDot'), vxSteps: $('vxSteps'),
  vxText: $('vxText'), vxTextMeta: $('vxTextMeta'), vxCopy: $('vxCopy'),

  // 主题切换（浅色 / 深色）
  btnTheme: $('btnTheme'),
};

// ---------------------------------------------------------------- 状态
const S = {
  page: 'live',
  connected: false,
  live: false,
  stale: false,
  portOpen: false,
  wifiDownlink: false,   // 板端正通过 WiFi 轮询取命令（拔掉 USB 也能下发）
  downlinkKind: null,    // 'serial' | 'wifi' | null
  transport: null,
  device: null,
  deviceId: null,
  deviceMac: null,
  deviceVerified: null,
  expectedDeviceId: null,
  lastDataAt: null,
  boardTs: null,
  boardIso: null,
  seq: null,
  meta: { units: {}, labels: {}, historyMax: 600 },
  history: new Map(),   // field -> [{t, v}]
  order: [],            // 字段出现顺序
  // 语音链路自检用：板端上报的上行健康度（录音 WAV 靠 WiFi 上传，这里能看出通不通）
  link: { upload_ok: null, upload_fail: null, upload_skip: null, rssi: null, rec: null, up: null },
};

let ws = null;
let needDraw = true;
let recording = false;

// ---------------------------------------------------------------- 工具
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('zh-CN', { hour12: false });
const pad = (n, w) => String(n).padStart(w, '0');
function fmtFull(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:${pad(d.getSeconds(), 2)}.${pad(d.getMilliseconds(), 3)}`;
}
/* 坐标轴刻度格式化：按量程选小数位，避免出现 1.76e-3 / 1.13e-5 这类
 * 科学计数法（刻度看着像坏了），同时把 -0.00 归一成 0.00 */const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 注意：服务端仍在每次推送里下发 meta.units / meta.labels（来自 config.json 的
// fieldUnits / fieldLabels，见 server.js 的 /api/state 与 WS hello），但本前端目前
// 没有消费它们 —— 传感器名走下面的 IMU_RE + AXIS_LABEL 静态映射，CSV 列名走
// config.sensorFields。原先的 labelOf() / unitOf() 两个辅助函数已删除（审计发现从未
// 被调用）。这里留注释说明协议字段仍然存在，以免误以为可以连服务端一起删。

// ---------------------------------------------------------------- 三轴加速度面板
const IMU_RE = /^acc_([xyz])_(raw|g|ms2)$/;
const AXIS_LABEL = { x: 'X 轴', y: 'Y 轴', z: 'Z 轴' };

// 水平归零基准：记录"板子平放"时的 X/Y 读数，之后圆点按相对值绘制。
// 传感器零偏或摆放倾斜都能靠一次归零校正，不影响上报的原始数值。
let LEVEL_ZERO = (() => {
  try {
    const v = JSON.parse(localStorage.getItem('levelZero') || 'null');
    return (v && Number.isFinite(v.x) && Number.isFinite(v.y)) ? v : null;
  } catch { return null; }
})();

function updateLevelCap() {
  if (els.levelCap) {
    els.levelCap.textContent = LEVEL_ZERO
      ? `相对水平面（已归零 X₀=${LEVEL_ZERO.x.toFixed(2)} Y₀=${LEVEL_ZERO.y.toFixed(2)}）`
      : '重力方向（水平放置时居中）';
  }
  if (els.btnLevelZero) els.btnLevelZero.textContent = LEVEL_ZERO ? '清除归零' : '水平归零';
}

function setLevelZero(z) {
  LEVEL_ZERO = z;
  try {
    if (z) localStorage.setItem('levelZero', JSON.stringify(z));
    else localStorage.removeItem('levelZero');
  } catch { /* 隐私模式下 localStorage 可能不可用 */ }
  updateLevelCap();
  needDraw = true;
}

/* 三轴面板的 DOM 节点缓存。
 *
 * 性能要点：原实现每收到一帧就 `els.imuPanel.innerHTML = col('x')+col('y')+col('z')`，
 * 即每秒重建约 10 次、每次 ~15 个节点 —— 浏览器必须重新解析 HTML 并重排整块面板。
 * 在 10Hz 上报下这会持续抢占主线程，表现为页面"卡顿"。
 * 改为：结构只建一次，之后仅更新文本与进度条宽度（不触发重排）。 */
let imuNodes = null;

function buildImuPanel() {
  els.imuPanel.innerHTML = '';
  const mk = (axis) => {
    const d = document.createElement('div');
    d.className = 'axis ' + axis;
    d.innerHTML =
      '<div class="axis-top">' +
        '<span class="axis-name ' + axis + '">' + AXIS_LABEL[axis] + '</span>' +
        '<span class="axis-ms2">— m/s²</span>' +
      '</div>' +
      '<div class="axis-g"><b>—</b><span class="u">g</span></div>' +
      '<div class="axis-bar"><i></i></div>';
    els.imuPanel.appendChild(d);
    return {
      ms2: d.querySelector('.axis-ms2'),
      g:   d.querySelector('.axis-g b'),
      bar: d.querySelector('.axis-bar i'),
    };
  };
  imuNodes = { x: mk('x'), y: mk('y'), z: mk('z') };
}

function imuEmpty(msg) {
  els.imuPanel.classList.remove('stale');
  imuNodes = null;                       // 结构已被替换，缓存失效
  els.imuPanel.innerHTML = `<div class="imu-empty">${escHtml(msg)}</div>`;
}

function renderImu(fields) {
  const axes = { x: {}, y: {}, z: {} };
  let has = false;
  for (const [k, v] of Object.entries(fields)) {
    const m = IMU_RE.exec(k);
    if (!m) continue;
    has = true;
    axes[m[1]][m[2]] = v;
  }
  if (!has) {
    imuEmpty('等待设备上报 acc_*_g / acc_*_ms2 真实数据…');
    els.imuTag.textContent = '等待板端上报';
    els.imuTag.className = 'tag';
    els.levelDot.style.left = '50%';
    els.levelDot.style.top = '50%';
    return;
  }

  if (!imuNodes) buildImuPanel();        // 首次有数据时建结构

  for (const axis of ['x', 'y', 'z']) {
    const a = axes[axis];
    const g = a.g != null ? a.g : null;
    const ms2 = a.ms2 != null ? a.ms2 : null;
    const n = imuNodes[axis];
    // 只在文本真的变了才写 DOM（避免无意义的重排）
    const ms2Text = ms2 != null ? fmtNum(ms2) + ' m/s²' : '— m/s²';
    if (n.ms2.textContent !== ms2Text) n.ms2.textContent = ms2Text;
    const gText = g != null ? fmtNum(g) : '—';
    if (n.g.textContent !== gText) n.g.textContent = gText;
    // 进度条：以 ±2g 为满量程，中心线为 0
    let barStyle = 'left:50%;width:0';
    if (g != null) {
      const w = clamp(Math.abs(g) / 2, 0, 1) * 50;
      barStyle = g >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
    }
    if (n.bar.style.cssText !== barStyle) n.bar.style.cssText = barStyle;
  }

  els.imuPanel.classList.toggle('stale', !S.live);
  const tagText = S.live ? '实时' : '停采保留';
  if (els.imuTag.textContent !== tagText) els.imuTag.textContent = tagText;
  const tagCls = 'tag' + (S.live ? ' tag-ok' : ' tag-warn');
  if (els.imuTag.className !== tagCls) els.imuTag.className = tagCls;

  // 重力方向指示：静止水平时居中；倾斜时圆点偏向重力在 XY 平面的投影方向。
  // 若已「水平归零」，则按相对基准的差值绘制。
  const ax = axes.x.g, ay = axes.y.g;
  if (ax != null && ay != null && Number.isFinite(ax) && Number.isFinite(ay)) {
    S.lastAx = ax; S.lastAy = ay;
    const zx = LEVEL_ZERO ? LEVEL_ZERO.x : 0;
    const zy = LEVEL_ZERO ? LEVEL_ZERO.y : 0;
    const R = 38;
    els.levelDot.style.left = clamp(50 - (ax - zx) * R, 10, 90) + '%';
    els.levelDot.style.top = clamp(50 - (ay - zy) * R, 10, 90) + '%';
  }
}

// ---------------------------------------------------------------- 状态渲染
function renderStatus() {
  const pill = els.statusPill;
  pill.classList.remove('pill-on', 'pill-off', 'pill-warn');

  if (!S.connected && !S.portOpen) {
    pill.classList.add('pill-off');
    els.statusText.textContent = '未检测到开发板';
    els.staleBadge.classList.add('hidden');
    els.offlineBanner.classList.remove('hidden');
    els.offlineTitle.textContent = '未检测到 ESP32 开发板';
    els.offlineHint.textContent = '设备拔出或离线时，此处不会显示任何数值。请连接开发板（USB 供电/调试），并确保已烧录上报程序。';
  } else if (!S.live && !S.lastDataAt) {
    pill.classList.add('pill-warn');
    els.statusText.textContent = '已连接 · 等待数据';
    els.staleBadge.classList.add('hidden');
    els.offlineBanner.classList.remove('hidden');
    els.offlineTitle.textContent = '已连接，但尚未收到数据';
    els.offlineHint.textContent = '开发板已连接但还没有上报任何一帧数据。请确认固件正在运行，且 WiFi 能访问本机服务地址。';
  } else if (!S.live) {
    // 停采保留：旧值与旧时间保留，提示「未更新」
    pill.classList.add('pill-warn');
    els.statusText.textContent = '已停采 · 保留末次数据';
    els.staleBadge.classList.remove('hidden');
    els.offlineBanner.classList.add('hidden');
  } else {
    pill.classList.add('pill-on');
    els.statusText.textContent = S.transport === 'wifi' ? '已连接 · WiFi 上报' : '已连接 · 串口';
    els.staleBadge.classList.add('hidden');
    els.offlineBanner.classList.add('hidden');
  }

  els.deviceId.textContent = S.deviceId || '—';
  renderDeviceCheck();
  renderVoiceLink();   // 板端在线 / 上传通道 / 板端 WiFi 随连接状态一起刷新
  renderVoiceHero();   // 决策卡随连接状态刷新（离线时要说清楚「插 USB」）

  els.mDeviceId.textContent = S.deviceId || '—';
  els.mMac.textContent = S.deviceMac || '—';
  els.mTransport.textContent = S.transport === 'wifi' ? 'WiFi（独立网络上传）'
    : S.transport === 'serial' ? 'USB 串口（调试通道）' : '—';

  els.boardTime.textContent = S.boardIso
    ? S.boardIso.replace('T', ' ').replace('Z', ' UTC')
    : (S.boardTs ? fmtFull(S.boardTs) : '—');
  els.recvTime.textContent = S.lastDataAt ? fmtFull(S.lastDataAt) : '—';

  if (S.lastDataAt && S.boardTs) {
    const sk = Math.round(S.lastDataAt - S.boardTs);
    els.skew.textContent = `${sk >= 0 ? '+' : ''}${sk} ms`;
    els.skew.style.color = Math.abs(sk) < 2000 ? 'var(--ok)' : 'var(--warn)';
  } else {
    els.skew.textContent = '—';
    els.skew.style.color = '';
  }

  if (S.lastDataAt) {
    const ago = ((Date.now() - S.lastDataAt) / 1000).toFixed(1);
    els.lastUpdate.textContent = `${fmtFull(S.lastDataAt)}（${ago}s 前）`;
  } else {
    els.lastUpdate.textContent = '—';
  }

  els.btnDisconnect.disabled = !S.connected && !S.portOpen;
}

// 每秒刷新「XX 秒前」
setInterval(() => { if (S.lastDataAt) renderStatus(); }, 1000);

// 本组设备身份校验徽章
function renderDeviceCheck() {
  const el = els.deviceCheck;
  if (!el) return;
  if (!S.expectedDeviceId) {
    el.className = 'badge-dev neutral';
    el.textContent = '未设本组标识';
    return;
  }
  if (S.deviceVerified === true) {
    el.className = 'badge-dev ok';
    el.textContent = '✓ 本组设备';
  } else if (S.deviceVerified === false) {
    el.className = 'badge-dev bad';
    el.textContent = '⚠ 非本组';
  } else {
    el.className = 'badge-dev neutral';
    el.textContent = '—';
  }
}

// ---------------------------------------------------------------- 清空
function clearAllData() {
  S.history.clear();
  S.order = [];
  imuEmpty('等待设备上报 acc_*_g / acc_*_ms2 真实数据…');
  els.imuTag.textContent = '等待板端上报';
  els.imuTag.className = 'tag';
  els.levelDot.style.left = '50%';
  els.levelDot.style.top = '50%';
  els.chartHint.textContent = '三轴加速度实时曲线（X 红 / Y 绿 / Z 蓝），窗口 10 秒。点「去直流」可把三条曲线叠到同一水平线，便于对比波形。数据由本组设备实时上报，页面未写死任何值。';
  needDraw = true;
}

// ---------------------------------------------------------------- 采样入库 + 渲染
function renderSample(fields, ts) {
  renderImu(fields);

  // 暂停时冻结波形：不再往历史缓冲追加，曲线停在当前画面（其他面板照常实时）
  if (CHART_PAUSED) return;

  // 用服务端采样时刻作横轴（比浏览器接收时刻稳），无则退回本地时间
  const t = Number.isFinite(ts) ? ts : Date.now();
  noteArrival();   // 记录到达节奏（用于"等待设备上报"提示与平滑播放说明）
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (!S.history.has(k)) S.history.set(k, []);
    const arr = S.history.get(k);
    arr.push({ t, v });
    const max = S.meta.historyMax || 600;
    if (arr.length > max) arr.splice(0, arr.length - max);
    if (!S.order.includes(k)) S.order.push(k);
  }

  needDraw = true;
}

// ---------------------------------------------------------------- 绘图
/* 画布尺寸缓存。
 *
 * 性能要点：getBoundingClientRect() 会强制浏览器立即完成一次同步布局
 * （forced synchronous layout）。图表每重绘一次就调用一次，8~10Hz 下等于
 * 每秒额外触发十几次全页重排 —— 这是实时页卡顿的第三个来源。
 * 画布尺寸只在「窗口缩放」和「页面切换」（隐藏时尺寸为 0）时才会变，
 * 因此缓存测量结果，仅在这两个时机失效重测。 */
const _rectCache = new WeakMap();
let _rectEpoch = 0;
function invalidateCanvasRects() { _rectEpoch++; }

function fitCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  let c = _rectCache.get(canvas);
  if (!c || c.epoch !== _rectEpoch) {
    const rect = canvas.getBoundingClientRect();
    c = { epoch: _rectEpoch, w: rect.width, h: rect.height };
    _rectCache.set(canvas, c);
  }
  const w = Math.max(1, Math.round(c.w || canvas.clientWidth || 300));
  const h = Math.max(1, Math.round(c.h || canvas.clientHeight || 200));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// 三轴曲线颜色（红/绿/蓝，与卡片图例一致）——仅作兜底，实际取 CSS 变量（见 chartTheme）
const AXIS_COLOR = { x: '#e24b4a', y: '#639922', z: '#378add' };

// ---------------------------------------------------------------- 主题（浅色 / 深色）
/* 主题由 <html data-theme="light|dark"> 控制；没设置时跟随系统 prefers-color-scheme
 * （CSS 侧用 :root:not([data-theme]) + prefers-color-scheme 实现，见 style.css）。
 *
 * canvas 是 JS 画出来的，拿不到 CSS 变量，所以这里把图表配色从 CSS 变量里读出来缓存；
 * 主题一变就清缓存 + 置 needDraw，下一帧立即用新配色重画。
 */
const THEME_KEY = 'imu-theme';
let _chartTheme = null;

function chartTheme() {
  if (_chartTheme) return _chartTheme;
  const cs = getComputedStyle(document.documentElement);
  const g = (name, fallback) => (cs.getPropertyValue(name) || '').trim() || fallback;
  _chartTheme = {
    grid: g('--chart-grid', '#eef1f6'),
    gridStrong: g('--chart-grid-strong', '#d8dfe9'),
    gridV: g('--chart-grid-v', '#f4f7fb'),
    label: g('--chart-label', '#8a94a6'),
    muted: g('--chart-muted', '#9aa5b5'),
    dotRing: g('--chart-dot-ring', '#ffffff'),
    waitBand: g('--chart-wait-band', 'rgba(255,176,32,0.07)'),
    waitText: g('--chart-wait-text', '#b8860b'),
    axis: {
      x: g('--chart-axis-x', AXIS_COLOR.x),
      y: g('--chart-axis-y', AXIS_COLOR.y),
      z: g('--chart-axis-z', AXIS_COLOR.z),
    },
  };
  return _chartTheme;
}

function currentTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') return attr;
  return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}

function applyTheme(theme, persist) {
  document.documentElement.setAttribute('data-theme', theme);
  if (persist) { try { localStorage.setItem(THEME_KEY, theme); } catch { /* 隐私模式下写不进，忽略 */ } }
  _chartTheme = null;   // 配色缓存失效，下一帧按新主题重取
  needDraw = true;      // 立即用新配色重画曲线
  if (els.btnTheme) els.btnTheme.setAttribute('aria-pressed', String(theme === 'dark'));
}

if (els.btnTheme) {
  els.btnTheme.onclick = () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
}
// 用户没手动选过时，系统主题一变要跟着走（选过就以选择为准）
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onSysChange = () => {
    try { if (!localStorage.getItem(THEME_KEY)) { _chartTheme = null; needDraw = true; } } catch { /* noop */ }
  };
  if (mq.addEventListener) mq.addEventListener('change', onSysChange);
  else if (mq.addListener) mq.addListener(onSysChange);
}

// 「去直流」模式：减去各轴窗口均值，三条曲线叠在同一水平线上，
// 便于像示波器那样对比三轴波形（绝对值仍在卡片左上角照常显示）。默认开启。
let CHART_AC = true;
// 波形暂停：冻结曲线（停止往历史缓冲里追加），其他面板继续实时刷新
let CHART_PAUSED = false;

/* 平滑播放（抗抖动缓冲）。
 *
 * 成因：板端每帧「同步 HTTP POST + printf」，偶发上传失败会重试，导致数据到达间隔
 * 从中位 ~0.5s 抖动到 1.5~4s（实测 p95=1.5s、最大 4.2s）。曲线右端只能在"有数据的时刻"
 * 前进，于是表现为「匀速流动 → 停住几秒 → 突然跳一段」，主观上像帧率下降。
 * 渲染本身没问题（受控长跑 60fps、0 长任务），所以修法不是"画得更快"，而是把不规则到达
 * 变成匀速播放：整幅曲线统一延后 CHART_DELAY_MS 绘制，落在缓冲里的点按时间轴匀速出场，
 * 空档 ≤ 延时即被完全吸收。
 * 取舍：曲线比真实时刻晚约 2 秒 —— 因此右端刻度不再写"现在"而是"-2s"如实标注；
 * 数据点位置、坐标刻度、时间轴同步关系都不变。默认关闭，用户可自行开启。 */
const CHART_DELAY_KEY = 'imu-smooth-delay';
const CHART_DELAY_MAX_MS = 2000;
let CHART_DELAY_MS = 0;

/* 数据到达节奏（用于判断"是不是在等设备上报"，只做展示用统计，不参与数据计算） */
const ARRIVAL_KEEP = 24;
const arrivalIntervals = [];
let lastArrivalAt = 0;
let newestPointAt = 0;      // 最新一个数据点入库的时刻（用于新点淡入）
function noteArrival() {
  const now = Date.now();
  if (lastArrivalAt) {
    arrivalIntervals.push(now - lastArrivalAt);
    if (arrivalIntervals.length > ARRIVAL_KEEP) arrivalIntervals.shift();
  }
  lastArrivalAt = now;
  newestPointAt = now;
}
/* 中位到达间隔：比均值更抗偶发空档的影响，用来定"多久没数据算异常" */
function medianArrivalMs() {
  if (!arrivalIntervals.length) return 0;
  const s = [...arrivalIntervals].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
// 去直流基准 / 量程的平滑跟随状态。窗口每滑动一帧，中位数与分位数都会小幅跳变，
// 直接拿来定标会让整幅画面抖动，这里做慢速跟随（指数平滑）。
const DC_REF = {};
const RANGE_SMOOTH = {};
/* 每帧复用的临时缓冲：量程分位计算不再每帧新建数组（避免 60 次/秒的分配与 GC 压力） */
const RANGE_BUF = [];

/* 图表数据缓存：三轴平滑序列（滑动平均 + 去直流基准）只在「有新数据 / 切开关」时重算；
 * 绘制本身每帧都做（60fps）。
 * 拆分原因：老实现"数据来一帧才画一帧"（≈1.75 次/秒），每次还按数据点整窗重映射，
 * 曲线是"一帧一帧跳"；改成"连续时间窗口 + 每帧重绘"后平滑滚动。 */
let _chartCache = { key: null, series: null };
let _chartBuildTs = 0;                 // 上次重建序列的时刻（批量更新限速用）
const CHART_REBUILD_MS = 100;          // 序列重建最小间隔

function _chartKey() {
  const suffix = els.chartUnit && els.chartUnit.value === 'ms2' ? 'ms2' : 'g';
  const arr = S.history.get('acc_x_' + suffix) || [];
  const lastT = arr.length ? arr[arr.length - 1].t : 0;
  return [lastT, suffix, CHART_AC ? 1 : 0].join('|');
}

/* 构建三轴平滑序列（滑动平均 + 去直流基准慢速跟随）。
 * 先对「整段历史」做 9 点滑动平均再截取窗口 —— 若只对窗口内数据做因果滑动平均，
 * 窗口最左侧（最旧）的点会因为之前的样本已移出窗口而平滑不足，噪声裸露、幅度看着变大。
 * 600 点滑动平均 + 排序相对贵，不能每帧做，只在有新数据时重算。 */
function buildChartCache() {
  const unit = els.chartUnit ? els.chartUnit.value : 'g';
  const suffix = unit === 'ms2' ? 'ms2' : 'g';
  const series = ['x', 'y', 'z'].map((ax) => {
    const full = S.history.get('acc_' + ax + '_' + suffix) || [];
    const smFull = smooth(full.map((p) => p.v), 9);
    if (CHART_AC && smFull.length) {
      // 用中位数作直流基准（比均值稳）；再做慢速跟随，
      // 否则窗口滑动时中位数跳变会让整条曲线上下抖
      const sorted = [...smFull].sort((a, b) => a - b);
      const raw = sorted[Math.floor(sorted.length / 2)];
      const key = ax + '_' + suffix;
      const prev = DC_REF[key];
      const ref = prev == null ? raw : prev + 0.12 * (raw - prev);
      DC_REF[key] = ref;
      for (let i = 0; i < smFull.length; i++) smFull[i] -= ref;
    }
    const start = Math.max(0, full.length - 300);
    const pts = [];
    for (let i = start; i < full.length; i++) pts.push({ t: full[i].t, v: smFull[i] });
    return { ax, n: full.length, lastAbs: full.length ? full[full.length - 1].v : 0, pts };
  }).filter((s) => s.pts.length >= 2);
  _chartCache = { key: _chartKey(), series };
}

const CHART_WINDOW_MS = 10000;   // 显示窗口固定为最近 10 秒（与老师示波器 -9s~0s 一致）

/* 二分查找：首个 t >= target 的索引（O(log n)），替代每帧 filter 全量扫描 + 新数组分配 */
/* 抽稀缓冲（复用，避免每帧分配）。仅在点数远多于像素列时启用。 */
const DEC_BUF = [];

/* 按像素列抽稀：每列保留该列的最小值与最大值（按时间先后输出），
   既减少绘制点数，又不会丢掉尖峰与包络。返回索引数组（复用缓冲）。 */
function decimateIdx(pts, lo, cnt, cw, X) {
  DEC_BUF.length = 0;
  let col = -1, iMin = -1, iMax = -1;
  const flush = () => {
    if (iMin < 0) return;
    if (iMax === iMin) DEC_BUF.push(iMin);
    else if (iMin < iMax) { DEC_BUF.push(iMin); DEC_BUF.push(iMax); }
    else { DEC_BUF.push(iMax); DEC_BUF.push(iMin); }
  };
  for (let k = 0; k < cnt; k++) {
    const i = lo + k;
    const cc = Math.round(X(pts[i].t));
    if (cc !== col) {
      flush();
      col = cc; iMin = i; iMax = i;
    } else {
      if (pts[i].v < pts[iMin].v) iMin = i;
      if (pts[i].v > pts[iMax].v) iMax = i;
    }
  }
  flush();
  return DEC_BUF;
}

function drawMainChart() {
  const unit = els.chartUnit ? els.chartUnit.value : 'g';
  const suffix = unit === 'ms2' ? 'ms2' : 'g';
  /* 批量更新：序列重建（600 点滑动平均 + 去直流中位数）最多每 100ms 一次。
     数据突发（如回放/高帧率上报）时不再每个样本都重建一遍；限速期间沿用上一帧序列，
     窗口仍在连续滚动，视觉无差异（最多滞后 100ms 的新点）。 */
  if (!_chartCache.series || _chartCache.key !== _chartKey()) {
    const tn = Date.now();
    if (!_chartCache.series || tn - _chartBuildTs >= CHART_REBUILD_MS) {
      buildChartCache();
      _chartBuildTs = tn;
    }
  }
  const { series } = _chartCache;
  const C = chartTheme();   // 画布配色：跟随当前主题（浅色 / 深色）
  const { ctx, w, h } = fitCanvas(els.mainChart);
  ctx.clearRect(0, 0, w, h);

  if (!series.length) {
    ctx.fillStyle = C.muted;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.connected ? '等待设备数据…' : '设备未连接，无曲线', w / 2, h / 2);
    return;
  }

  const padL = 58, padR = 14, padT = 18, padB = 26;
  const cw = w - padL - padR, ch = h - padT - padB;

  /* X 轴：固定为「最近 10 秒」连续时间窗口，不随数据点重映射。
   * 数据点按自身采样时刻落到对应横坐标，窗口随时间平滑左移 → 曲线连续滚动。
   * 开启平滑播放时整幅曲线统一延后 CHART_DELAY_MS：落在缓冲里的点按时间轴匀速出场，
   * 从而吸收设备偶发的上报空档（位置仍是真实时刻，只是"播放进度"稍晚）。 */
  const latestT = series[0].pts.length ? series[0].pts[series[0].pts.length - 1].t : 0;
  const nowReal = Date.now();
  const now = CHART_PAUSED ? latestT : (nowReal - CHART_DELAY_MS);   // 暂停时窗口冻结在最新数据时刻
  const tStart = now - CHART_WINDOW_MS;

  // Y 轴量程：默认「自动」（2%~98% 分位定标 + 慢速跟随）；可锁定固定档位。
  // 只用窗口内的点定标，每帧重算（~50 点排序很便宜），指数平滑保证量程不抖。
  const rangeSel = els.chartRange ? els.chartRange.value : 'auto';
  let min, max;
  if (rangeSel !== 'auto') {
    const half = Number(rangeSel) * (unit === 'ms2' ? 9.80665 : 1);
    min = -half; max = half;
  } else {
    // 复用同一个缓冲数组（每帧 new Array 会产生 60 次/秒的垃圾）
    const vals = RANGE_BUF;
    vals.length = 0;
    for (const s of series) for (const p of s.pts) if (p.t >= tStart) vals.push(p.v);
    vals.sort((a, b) => a - b);
    const pick = (f) => vals.length ? vals[Math.min(vals.length - 1, Math.max(0, Math.round((vals.length - 1) * f)))] : 0;
    min = pick(0.02); max = pick(0.98);
    if (!Number.isFinite(min) || !Number.isFinite(max)) { min = -1; max = 1; }
    if (min === max) { const d = Math.abs(min) * 0.05 || 1; min -= d; max += d; }
    const pd = (max - min) * 0.15;
    min -= pd; max += pd;
    // 最小跨度 0.8g：静止时噪声只占约 2.5%（画面很稳），
    // 轻微晃动约 25%（可见但不过度），剧烈晃动仍会自动扩量程撑满。
    const minSpan = unit === 'ms2' ? 8 : 0.8;
    if (max - min < minSpan) { const mid = (min + max) / 2; min = mid - minSpan / 2; max = mid + minSpan / 2; }
    // 量程慢速跟随：窗口滑动时 2%~98% 分位会小幅跳变，
    // 直接定标会让整幅画面抖动，这里做指数平滑跟随。
    const rk = 'r_' + suffix + (CHART_AC ? '_ac' : '');
    const pr = RANGE_SMOOTH[rk];
    if (pr) { min = pr.min + 0.2 * (min - pr.min); max = pr.max + 0.2 * (max - pr.max); }
    RANGE_SMOOTH[rk] = { min, max };
  }

  const X = (t) => padL + ((t - tStart) / CHART_WINDOW_MS) * cw;
  const Y = (v) => padT + ch - ((v - min) / (max - min)) * ch;

  ctx.font = '11px Consolas, monospace';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4;
    const y = Y(v);
    ctx.strokeStyle = i === 0 ? C.gridStrong : C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillStyle = C.label;
    ctx.fillText(fmtAxis(v, max - min), padL - 8, y);
  }

  // X 轴：-10s … 现在（绝对时间，随窗口滚动），与老师示波器的 -9s~0s 一致
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let i = 0; i <= 5; i++) {
    const t = tStart + (CHART_WINDOW_MS * i) / 5;
    const x = X(t);
    if (i > 0 && i < 5) {
      ctx.strokeStyle = C.gridV; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ch); ctx.stroke();
    }
    const secs = Math.round((nowReal - t) / 1000);
    ctx.fillStyle = C.label;
    ctx.fillText(secs <= 0 ? '现在' : `-${secs}s`, x, padT + ch + 7);
  }

  // 三条曲线（各自颜色）——用二次贝塞尔画平滑曲线（穿过相邻点中点），
  // 比直线段折线视觉上更柔顺，接近示波器观感。
  // 只画窗口内的点；左边缘多留 300ms，让曲线出画时不生硬截断。
  //
  // 性能：不再每帧对三轴各做一次 filter（3 个新数组/帧 → 每秒约 180 次分配），
  // 改用「二分定位窗口起点 + 按索引遍历」；点数远多于像素列时才按列抽稀。
  const tMin = tStart - 300;
  for (const s of series) {
    const c = C.axis[s.ax];
    const pts = s.pts;
    const lo = lowerBoundByTime(pts, tMin);      // 窗口起点索引（O(log n)）
    const cnt = pts.length - lo;
    if (cnt < 2) continue;
    // 抽稀：每个像素列最多保留 2 个点（该列的最小/最大值，按时间顺序），
    // 保证视觉包络与峰值不丢。当前数据率（约 2 帧/秒、窗口约 25 点）远低于阈值，不会触发。
    const list = (cnt > cw * 2) ? decimateIdx(pts, lo, cnt, cw, X) : null;
    const n = list ? list.length : cnt;
    const at = (k) => (list ? pts[list[k]] : pts[lo + k]);
    ctx.beginPath();
    ctx.moveTo(X(at(0).t), Y(at(0).v));
    if (n === 2) {
      ctx.lineTo(X(at(1).t), Y(at(1).v));
    } else {
      for (let i = 1; i < n - 1; i++) {
        const cx = X(at(i).t), cy = Y(at(i).v);
        const nx = X(at(i + 1).t), ny = Y(at(i + 1).v);
        ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
      }
      ctx.lineTo(X(at(n - 1).t), Y(at(n - 1).v));
    }
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
    const last = at(n - 1);
    ctx.beginPath(); ctx.arc(X(last.t), Y(last.v), 3.2, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = C.dotRing; ctx.lineWidth = 1.5; ctx.stroke();
  }

  /* 「等待设备上报」可视化。
   * 实测：板端每帧同步上传，偶发重试让数据到达间隔从中位 ~0.5s 抖到 1.5~4s。
   * 空档期曲线右端必然停住 —— 这是"数据还没到"，不是"画面卡了"。
   * 把它如实画出来（淡色等待带 + 虚线 + 真实等待秒数），既解释停顿也便于判断板端状态。
   * 等待带只覆盖"确实没有任何数据到达"的区间，不绘制任何推测值。 */
  if (!CHART_PAUSED && latestT) {
    const waitMs = nowReal - latestT;
    const waitThresh = Math.max(1500, medianArrivalMs() * 2.5);
    const xLast = X(latestT);
    if (waitMs > waitThresh && xLast < w - padR - 20) {
      const bandW = (w - padR) - xLast;
      ctx.fillStyle = C.waitBand;
      ctx.fillRect(xLast, padT, bandW, ch);
      ctx.strokeStyle = C.waitText; ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(xLast, padT); ctx.lineTo(xLast, padT + ch); ctx.stroke();
      ctx.setLineDash([]);
      if (bandW > 104) {
        ctx.fillStyle = C.waitText;
        ctx.font = '12px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`等待设备上报 ${(waitMs / 1000).toFixed(1)}s`, xLast + bandW / 2, padT + ch / 2);
      }
    }
  }

  // 左上角：三轴当前绝对值读数（去直流模式下仍显示绝对值）+ 采样点数
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  let lx = padL + 2;
  for (const s of series) {
    const txt = `${s.ax.toUpperCase()} ${fmtNum(s.lastAbs)}`;
    ctx.fillStyle = AXIS_COLOR[s.ax];
    ctx.fillText(txt, lx, 2);
    lx += ctx.measureText(txt).width + 14;
  }
  ctx.fillStyle = CHART_PAUSED ? C.axis.x : C.muted;
  const smoothTag = CHART_DELAY_MS > 0 ? ` · 平滑播放 -${Math.round(CHART_DELAY_MS / 1000)}s` : '';
  ctx.fillText(`· 最近 ${series[0].pts.length} 点${CHART_AC ? ' · 去直流' : ''}${CHART_PAUSED ? ' · 已暂停' : ''}${smoothTag}`, lx, 2);
}

/* 滑动平均：仅用历史值（因果滤波），窗口=n 点时噪声幅度降低约 √n 倍 */
function frame() {
  // 实时页：每帧重绘（X 轴按当前时间连续滚动，曲线平滑左移）—— 流畅的关键。
  // 暂停时冻结波形：只在需要时（主题切换/窗口缩放）重画，窗口冻结在最新数据时刻。
  // 其他页面画布不可见（尺寸为 0），不绘制。
  if (S.page === 'live') {
    if (CHART_PAUSED) {
      if (needDraw) { needDraw = false; drawMainChart(); }
    } else {
      needDraw = false;
      drawMainChart();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.addEventListener('resize', () => { needDraw = true; invalidateCanvasRects(); });

// ---------------------------------------------------------------- 远程采集（第 2 周）
// 核心原则：只展示带 request_id 的新观测，绝不拿数据库里的旧值冒充本次结果。
let COLLECT = { current: null, mockDevice: false, reportPaused: false, timeoutMs: 8000 };

const pad2 = (n) => String(n).padStart(2, '0');
/* 当前可用的下行通道：串口优先，其次 WiFi 轮询（拔掉 USB 也能下发） */
function downlinkLabel() {
  if (S.portOpen) return 'USB 串口';
  if (S.wifiDownlink) return 'WiFi 轮询';
  return null;
}

function renderCollectMode() {
  if (!els.collectMode) return;
  const kind = downlinkLabel();
  if (COLLECT.mockDevice) {
    els.collectMode.textContent = '模拟模式';
    els.collectMode.className = 'tag tag-sim';
  } else if (kind) {
    els.collectMode.textContent = '命令通道就绪 · ' + kind;
    els.collectMode.className = 'tag tag-ok';
  } else {
    els.collectMode.textContent = '命令通道不可用';
    els.collectMode.className = 'tag tag-warn';
  }
  if (els.btnReportToggle) {
    els.btnReportToggle.textContent = COLLECT.reportPaused ? '恢复周期上报' : '暂停周期上报';
  }
  if (els.collectChannel) {
    if (COLLECT.mockDevice) {
      els.collectChannel.textContent = '⚠ 模拟模式已开启：命令不经过真实串口，回执与观测由服务端自答（仅供联调，不代表实物执行）。';
    } else if (S.portOpen) {
      els.collectChannel.textContent = `命令通道：USB 串口 · 超时阈值 ${COLLECT.timeoutMs} ms`;
    } else if (S.wifiDownlink) {
      els.collectChannel.textContent = `命令通道：WiFi 轮询（板端定期来取命令）· 超时阈值 ${COLLECT.timeoutMs} ms —— 已拔掉 USB 也能下发。`;
    } else {
      els.collectChannel.textContent = '命令通道不可用：串口未打开，且开发板未通过 WiFi 来取命令。请连接设备，或检查固件的 WiFi 凭据。';
    }
  }
}

function renderCollect(req) {
  if (!els.collectSteps) return;
  if (!req) {
    els.collectReqId.textContent = '—';
    els.collectSteps.innerHTML = '';
    els.collectNote.textContent = '';
    els.collectObs.innerHTML = '<div class="obs-empty">尚未发起采集请求。</div>';
    els.collectSim.classList.add('hidden');
    return;
  }
  COLLECT.current = req;
  els.collectReqId.textContent = req.request_id;
  els.collectSim.classList.toggle('hidden', !req.simulated);

  const row = (label, ts, cls, extra) =>
    `<li class="${cls}"><span class="st-time">${ts ? fmtClock(ts) : ''}</span>${escHtml(label)}${extra ? ' · ' + escHtml(extra) : ''}</li>`;

  const rows = [];
  rows.push(row('已提交请求', req.created_at, 'done'));
  rows.push(row('已下发到设备', req.dispatched_at, req.dispatched_at ? 'done' : (req.status === 'failed' ? 'fail' : ''), req.error || ''));
  rows.push(row('设备已接收（回执）', req.acked_at, req.acked_at ? 'done' : '', req.ack_status ? 'ack=' + req.ack_status : ''));
  if (req.status === 'completed') rows.push(row('完成 · 收到本次新观测', req.completed_at, 'done'));
  else if (req.status === 'timeout') rows.push(row('超时 · 未收到新观测', req.timeout_at, 'fail'));
  else if (req.status === 'failed') rows.push(row('失败', req.created_at, 'fail'));
  else rows.push(row('等待本次新观测…', null, 'active'));

  els.collectSteps.innerHTML = rows.join('');
  els.collectNote.textContent = req.note || '';

  const o = req.observation;
  if (!o) {
    els.collectObs.innerHTML = (req.status === 'timeout' || req.status === 'failed')
      ? '<div class="obs-empty">本次<b>没有</b>收到新观测 —— 不会用数据库里的旧值代替。</div>'
      : '<div class="obs-empty">尚未收到本次新观测…</div>';
    return;
  }
  const f = o.fields || {};
  const num = (v) => (typeof v === 'number' ? v.toFixed(3) : (v == null ? '—' : v));
  const ck = o.checks || {};
  const mk = (label, key) => ck[key] === true
    ? `<span class="obs-check ok">✓ ${label}</span>`
    : ck[key] === false ? `<span class="obs-check no">✗ ${label}</span>` : '';
  els.collectObs.innerHTML = `
    <div class="obs-grid">
      <div class="obs-item"><div class="k">X 轴</div><div class="v">${num(f.acc_x_g)} g</div></div>
      <div class="obs-item"><div class="k">Y 轴</div><div class="v">${num(f.acc_y_g)} g</div></div>
      <div class="obs-item"><div class="k">Z 轴</div><div class="v">${num(f.acc_z_g)} g</div></div>
    </div>
    <div class="obs-meta">
      观测到达：<code>${fmtClock(o.recv_ts)}</code>　板端序号：<code>${o.seq == null ? '—' : o.seq}</code>　request_id：<code>${escHtml(req.request_id)}</code><br>
      ${mk('到达晚于下发', 'arrived_after_dispatch')}
      ${mk('序号递增（确为新采样）', 'seq_increased')}
      ${req.simulated ? '<span class="obs-check no">⚠ 模拟数据，非实物执行</span>' : ''}
    </div>`;
}

async function doCollect() {
  if (!els.btnCollect) return;
  els.btnCollect.disabled = true;
  els.btnCollect.textContent = '下发中…';
  try {
    const j = await (await fetch('/api/collect', { method: 'POST' })).json();
    if (j && j.request) renderCollect(j.request);
  } catch (_) { /* 交给 WS 推送 */ }
  setTimeout(() => {
    els.btnCollect.disabled = false;
    els.btnCollect.textContent = '采集一次最新数据';
  }, 600);
}

async function loadCollect() {
  try {
    const j = await (await fetch('/api/collect')).json();
    COLLECT.mockDevice = !!j.mockDevice;
    COLLECT.timeoutMs = j.timeoutMs || 8000;
    if (j.requests && j.requests.length) renderCollect(j.requests[0]);
    renderCollectMode();
  } catch (_) { /* 忽略 */ }
}

if (els.btnCollect) els.btnCollect.onclick = doCollect;
if (els.btnReportToggle) els.btnReportToggle.onclick = async () => {
  const action = COLLECT.reportPaused ? 'resume' : 'pause';
  els.btnReportToggle.disabled = true;
  try {
    const j = await (await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })).json();
    if (j.ok) COLLECT.reportPaused = !!j.reportPaused;
    else if (j.note) els.collectChannel.textContent = j.note;
  } catch (_) { /* 忽略 */ }
  els.btnReportToggle.disabled = false;
  renderCollectMode();
};

// ---------------------------------------------------------------- 教学求助（第 3 周）
// 原则：网页只显示「服务端确认过」的事实。
//   · 没收到服务端的求助事件 → 一律显示「暂无求助」，绝不凭空显示"对方已收到"
//   · 点「我已收到」后若命令通道不可用 → 明确提示"未送达"，不谎称对方已收到
let HELP = { data: null, channelReady: false };

const HELP_STATUS_TEXT = {
  idle: '暂无求助',
  received: '收到求助 · 等待回应',
  acknowledged: '已回应',
  cancelled: '已取消',
};

function renderHelpChannel() {
  if (!els.helpChannel) return;
  const d = HELP.data || {};
  const kind = HELP.channelReady ? (d.channelKind || (S.portOpen ? 'serial' : null)) : null;
  if (kind === 'serial') {
    els.helpChannel.textContent = '命令通道：USB 串口就绪 —— 回应会真实下发到开发板，板端会回执确认。';
  } else if (kind === 'wifi') {
    els.helpChannel.textContent = '命令通道：WiFi 轮询就绪 —— 回应会被开发板取走并回执确认（无需 USB 线）。';
  } else {
    els.helpChannel.textContent = '⚠ 命令通道不可用（串口未打开，开发板也未通过 WiFi 来取命令）：此时点「我已收到」不会送达开发板，板端不会显示「对方已收到」。';
  }
}

function renderHelp(h) {
  if (!els.helpTag) return;
  HELP.data = h || null;
  const d = h || {};
  const st = d.status || 'idle';

  els.helpTag.textContent = HELP_STATUS_TEXT[st] || '暂无求助';
  els.helpTag.className = 'tag' + (st === 'received' ? ' tag-warn' : st === 'acknowledged' ? ' tag-ok' : '');

  // 导航上的红点：有待回应的求助时提示
  if (els.helpBadge) els.helpBadge.classList.toggle('hidden', st !== 'received');

  // 告警区
  let cls = 'help-alert', icon = '·', title = '当前没有求助';
  let desc = '佩戴者按下开发板上的功能键后，这里会显示求助，并提示你回应。';
  if (st === 'received') {
    cls += ' warn'; icon = '!';
    title = '收到求助 · 请回应';
    desc = '佩戴者已在板端按键，板端 LED 快闪、屏幕显示「求助已发送」。点「我已收到」把回应送回开发板。';
  } else if (st === 'acknowledged') {
    cls += ' ok'; icon = '✓';
    if (d.ack_delivered === true) {
      title = '已回应 · 板端已确认';
      desc = '板端已回执：屏幕已显示「对方已收到」。';
    } else if (d.ack_delivered === false) {
      cls = 'help-alert warn'; icon = '!';
      title = '回应未被板端接受';
      desc = '板端回执：当前没有进行中的求助，未显示「对方已收到」。';
    } else {
      title = '回应已下发 · 等待板端回执';
      desc = '回应命令已写出串口，等待板端回执确认显示。';
    }
  } else if (st === 'cancelled') {
    icon = '×';
    title = '求助已取消';
    desc = '求助已结束（佩戴者按键取消，或查看者取消）。';
  }
  if (els.helpAlert) {
    els.helpAlert.className = cls;
    const ic = els.helpAlert.querySelector('.ha-icon');
    if (ic) ic.textContent = icon;
  }
  if (els.helpTitle) els.helpTitle.textContent = title;
  if (els.helpDesc) els.helpDesc.textContent = desc;

  // 按钮可用性
  if (els.btnHelpAck) els.btnHelpAck.disabled = (st !== 'received');
  if (els.btnHelpCancel) els.btnHelpCancel.disabled = !(st === 'received' || st === 'acknowledged');
  if (els.helpId) els.helpId.textContent = d.help_id || '—';
  if (els.helpNote) els.helpNote.textContent = d.note || '';

  // 状态时间线
  if (els.helpSteps) {
    if (st === 'idle') {
      els.helpSteps.innerHTML = '<li>尚无求助事件</li>';
    } else {
      const row = (label, ts, c, extra) =>
        `<li class="${c}"><span class="st-time">${ts ? fmtClock(ts) : ''}</span>${escHtml(label)}${extra ? ' · ' + escHtml(extra) : ''}</li>`;
      const rows = [];
      rows.push(row('板端按键 · 本地 LED/屏幕立即反馈（不依赖网络）', d.received_at, 'done'));
      rows.push(row('服务端收到求助（远端接收证据）', d.received_at, 'done'));
      if (d.ack_sent_at) rows.push(row('查看者回应 · 命令已下发', d.ack_sent_at, 'done'));
      else if (st === 'received') rows.push(row('等待查看者回应…', null, 'active'));
      if (d.ack_delivered === true) rows.push(row('板端回执 · 屏幕已显示「对方已收到」', d.ack_sent_at, 'done'));
      else if (d.ack_sent_at && d.ack_delivered == null) rows.push(row('等待板端回执…', null, 'active'));
      if (d.cancelled_at) rows.push(row('求助已取消', d.cancelled_at, 'done'));
      els.helpSteps.innerHTML = rows.join('');
    }
  }

  // 证据链
  if (els.helpEvidence) {
    if (st === 'idle') {
      els.helpEvidence.innerHTML = '<div class="obs-empty">尚无求助记录。</div>';
    } else {
      const skew = (d.board_ts && d.received_at) ? Math.round(d.received_at - d.board_ts) : null;
      const yes = (b) => b === true ? '<span class="obs-check ok">✓ 是</span>'
        : b === false ? '<span class="obs-check no">✗ 否</span>'
        : '<span class="obs-check">· 等待</span>';
      els.helpEvidence.innerHTML = `
        <div class="obs-grid">
          <div class="obs-item"><div class="k">本地反馈</div><div class="v">LED+屏幕</div></div>
          <div class="obs-item"><div class="k">服务端接收</div><div class="v">${d.received_at ? fmtClock(d.received_at) : '—'}</div></div>
          <div class="obs-item"><div class="k">板端时间偏差</div><div class="v">${skew == null ? '—' : (skew >= 0 ? '+' : '') + skew + 'ms'}</div></div>
        </div>
        <div class="obs-meta">
          help_id：<code>${escHtml(d.help_id || '—')}</code>　板端序号：<code>${d.seq == null ? '—' : d.seq}</code><br>
          回应命令已写出串口：${yes(d.ack_channel_ok)}　板端回执已显示「对方已收到」：${yes(d.ack_delivered)}
          ${d.mockDevice ? '<br><span class="obs-check no">⚠ 当前为模拟模式，未走真实串口</span>' : ''}
        </div>`;
    }
  }

  // 历史求助事件（来自服务端落盘文件，重启不丢）
  if (els.helpHistory) {
    const hist = Array.isArray(d.history) ? d.history : [];
    if (els.helpHistoryCount) {
      els.helpHistoryCount.textContent = hist.length ? `${hist.length} 条` : '—';
    }
    if (!hist.length) {
      els.helpHistory.innerHTML = '<div class="obs-empty">尚无历史事件。</div>';
    } else {
      // 事件名 → 中文说明（与 server.js helpLog 的 ev 取值一一对应）
      const EV_TEXT = {
        received: '板端上报求助 · 服务端已接收',
        cancelled: '板端取消求助',
        ack_sent: '查看者回应已下发',
        ack_mock: '模拟模式回应（未走真实通道）',
        ack_failed: '回应未送达设备',
        cancel_sent: '查看者取消已下发',
        ack_delivered: '板端回执 · 屏幕已显示「对方已收到」',
        ack_rejected: '板端拒绝回应（无进行中求助）',
        cancel_delivered: '板端确认取消',
        reset: '手动复位',
      };
      // 倒序：最新的在最上面，便于一眼看到最近发生了什么
      const rows = hist.slice().reverse().map((e) => {
        const t = e.at ? fmtClock(e.at) : '—';
        const label = EV_TEXT[e.ev] || e.ev || '未知事件';
        const id = e.help_id ? ` · <code>${escHtml(e.help_id)}</code>` : '';
        const dev = e.device_id ? ` · ${escHtml(e.device_id)}` : '';
        return `<li><span class="st-time">${t}</span>${escHtml(label)}${id}${dev}</li>`;
      });
      els.helpHistory.innerHTML = `<ol class="steps">${rows.join('')}</ol>`;
    }
  }

  renderHelpChannel();
}

async function helpAction(action) {
  try {
    const j = await (await fetch('/api/help', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })).json();
    if (j && j.help) renderHelp(j.help);
    else if (j && j.note && els.helpNote) els.helpNote.textContent = j.note;
  } catch (_) { /* 交给 WS 推送 */ }
}

// ---------------------------------------------------------------- 摄像头（OV2640）
const CAM = { streaming: false, hasFrame: false, frames: 0, seq: 0, size: null, bytes: 0, viewers: 0,
              hasSnapshot: false, snapshotAt: 0, snapshotSize: null, snapshotBytes: 0, timer: null,
              /* 板端自报「摄像头不可用」时的原文（例如 'no_camera 0x105'）。
               * 有值就说明不是网络问题，而是 esp_camera_init 没成功。 */
              camError: null, boardAck: null,
              /* 第 7 周：按需采集的记录。shot 是最近一条，shots 是保留的最近 N 条。
               * 每次请求都有自己的 shot_id 与 state，绝不拿上一张成功图冒充本次结果。 */
              shot: null,
  /** 正在回放的历史采集（null = 显示本次结果）；回放绝不影响「本次」指向 */
  replay: null, shots: [], snapshotKeep: 5 };

/* 把固件回执翻成人话。errno 对照见
 * firmware/s3eye_imu_idf/main/cam_stream.c 文件头注释。
 * ★ 2026-11-11 修正：这张表原来整体错位一格（0x101 写成 ESP_FAIL、
 *   0x106 写成 NOT_FOUND），导致 0x106（NOT_SUPPORTED）被说成「找不到设备
 *   → 查排线」，把排查方向带偏。真值以 esp_err.h 为准：
 *   esp-idf-v5.4.4/components/esp_common/include/esp_err.h L25-L32。 */

async function camControl(action) {
  if (!els.camNote) return;
  els.camNote.textContent = action === 'retry' ? '正在让板端重试初始化摄像头…'
    : action === 'start' ? '正在下发「开启画面」命令…' : '正在下发「停止」命令…';
  try {
    /* 参数由固件默认值决定，前端不传 —— 用户点一次即可，无需理解取舍。 */
    const d = await (await fetch('/api/cam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })).json();
    /* 现在服务端会等板端回执（不再把「写进串口」当成功），
     * 所以这里可以直接按板子的真实态度说话。 */
    const ack = d.ack_status || null;
    if (d.ok) {
      els.camNote.textContent = action === 'start'
        ? `板端已确认开启，等待第一帧…（320x240 · 画质 ${CAM_LIVE_QUALITY} · 目标 ${CAM_LIVE_FPS} 帧/秒）`
        : action === 'retry'
          ? '板端重试初始化成功（回执 ' + (ack || 'cam_init_ok') + '），现在可以点「开启实时画面」。'
          : '板端已确认停止推流。';
    } else if (ack && /^no_camera/i.test(ack)) {
      els.camNote.textContent = '⚠ 板端报告摄像头不可用：' + camErrorText(ack) +
        '。这不是网络问题 —— 请检查摄像头排线是否插紧、PSRAM 是否开启、SCCB 是否与 IMU 共用总线，' +
        '然后再点「重试初始化摄像头」。';
    } else {
      els.camNote.textContent = '⚠ ' + (d.note || '命令未送达板端（串口未打开、板端也未在轮询）。');
    }
    await loadCam();
  } catch (e) {
    els.camNote.textContent = '下发失败：' + e.message;
  }
}

async function loadCam() {
  try {
    const d = await (await fetch('/api/cam', { cache: 'no-store' })).json();
    CAM.streaming = !!d.streaming;
    CAM.hasFrame  = !!d.hasFrame;
    CAM.frames    = d.frames || 0;
    CAM.seq       = d.seq || 0;
    CAM.size      = d.size || null;
    CAM.bytes     = d.bytes || 0;
    CAM.viewers   = d.viewers || 0;
    CAM.hasSnapshot   = !!d.hasSnapshot;
    CAM.snapshotAt    = d.snapshotAt || 0;
    CAM.snapshotSize  = d.snapshotSize || null;
    CAM.snapshotBytes = d.snapshotBytes || 0;
    CAM.camError      = d.camError || null;
    CAM.boardAck      = d.boardAck || null;
    CAM.shot          = d.shot || null;
    CAM.shots         = Array.isArray(d.shots) ? d.shots : [];
    CAM.snapshotKeep  = d.snapshotKeep || CAM.snapshotKeep;
    renderCam();
    resolveShotPending();
  } catch (_) { /* 网络抖动忽略 */ }
}

/* 摄像头参数固定为实测最优点（2026-10-15 实测，WiFi 上行）：
 *   分辨率/画质/帧率争夺同一条链路带宽（实测上限约 500 kbps），无法同时最大化：
 *     240x240 → 6.3 帧/秒（单帧 7.4KB）
 *     320x240 → 6.7 帧/秒（单帧 9.3KB）  ★ 最优点
 *     400x296 → 1.7 帧/秒（单帧 13.9KB，带宽崩溃）
 *     640x480 → 0   帧/秒（帧缓冲不足，彻底卡死）
 *   帧率档位原本也不生效：选 15fps 实测仅 3.9 帧/秒（由链路带宽决定）。
 * 因此不再让用户配置，固定为最优点；抓拍仍用高分辨率（单张，慢一点可接受）。 */
const CAM_LIVE_QUALITY   = 12;   // 实测清晰度/带宽平衡点（直播档）
const CAM_LIVE_FPS       = 10;   // 实测上限约 6.7，设 10 交由链路决定
const CAM_SHOT_FRAMESIZE = 10;   // 640x480 VGA（抓拍单张，慢一点可接受）

/* 抓拍是异步的：下发命令后要等板端抓完、编码、经链路回传。
 * 这里用「snapshotAt 是否变化」作为唯一判据 —— 变化了才算真拿到新帧，
 * 否则一律如实报超时，绝不显示成功。 */
let camShotPending = false;
let camShotTimer = null;
let camShotBaseline = 0;

function resolveShotPending() {
  if (!camShotPending) return;
  if (CAM.snapshotAt && CAM.snapshotAt !== camShotBaseline) {
    camShotPending = false;
    clearTimeout(camShotTimer);
    if (els.camNote) {
      els.camNote.textContent =
        `✅ 已抓到一张：${CAM.snapshotSize || '?'} · ${(CAM.snapshotBytes / 1024).toFixed(1)} KB`;
    }
  }
}

/* 采集状态 → 人话。四态都要能一眼分辨：
 *   requested / capturing → 采集中（还没结果）
 *   captured              → 已采集（带时间）
 *   blocked               → 画面不可用（镜头被挡 / 全黑）
 *   failed                → 采集失败（命令没送到、板端没回帧、超时）
 * 注意：captured 只在服务端真的收到本次命令对应的一帧之后才会出现，
 * 所以「上一张成功的图」不可能被标成本次采集成功。 */
const CAM_SHOT_STATE_TEXT = {
  requested: '已下发，等板端开始拍',
  capturing: '板端正在拍，等画面回传',
  captured:  '已采集',
  blocked:   '画面不可用',
  failed:    '采集失败',
};

function camShotStateClass(state) {
  if (state === 'captured') return 'tag tag-ok';
  if (state === 'blocked' || state === 'failed') return 'tag tag-err';
  if (state === 'requested' || state === 'capturing') return 'tag tag-warn';
  return 'tag';
}

/* 回放一张历史采集。
 * 用途（课程「备用路径」）：真实采集不可用时，用获授权的历史图像练习。
 * 铁律：回放只改「这一屏显示哪一张」，绝不动 CAM.shot —— 否则「上次图像冒充
 * 本次成功」就回来了。所以这里只写 CAM.replay，renderCamShot() 里单独判。 */
function setCamReplay(shotId) {
  if (!shotId) { CAM.replay = null; renderCamShot(); return; }
  const rec = (CAM.shots || []).find((x) => x.shot_id === shotId) || null;
  if (!rec || rec.state !== 'captured') {
    if (els.camShotState) els.camShotState.textContent = '这条记录没有可用画面，不能回放';
    return;
  }
  CAM.replay = rec;
  renderCamShot();
}

function renderCamShot() {
  const replay = CAM.replay || null;
  /* 回放时显示历史那张，但「本次」仍是 CAM.shot —— 两者分开，互不覆盖 */
  const sh = replay || CAM.shot || null;
  const state = sh ? sh.state : null;

  if (els.camShotTag) {
    els.camShotTag.textContent = sh
      ? (CAM_SHOT_STATE_TEXT[state] || state || '未知状态')
      : '还没有采集';
    els.camShotTag.className = camShotStateClass(state);
  }

  /* 只有 captured 才允许显示图，且 URL 必须带本次 shot_id —— 这样浏览器与服务端
   * 都不可能把上一张成功的图当成本次结果。 */
  if (els.camShot) {
    const viewable = sh && state === 'captured' && sh.shot_id;
    if (viewable) {
      const url = '/api/cam/snapshot.jpg?shot_id=' + encodeURIComponent(sh.shot_id);
      if (els.camShot.getAttribute('src') !== url) els.camShot.setAttribute('src', url);
      els.camShot.classList.remove('hidden');
      if (els.camShotPlaceholder) els.camShotPlaceholder.classList.add('hidden');
      if (els.camShotDownload) { els.camShotDownload.setAttribute('href', url); els.camShotDownload.classList.remove('hidden'); }
      if (els.camShotInfo) {
        els.camShotInfo.textContent =
          `${sh.size || '?'} · ${((sh.bytes || 0) / 1024).toFixed(1)} KB · 采集于 ${fmtTime(sh.captured_at)}`;
      }
    } else {
      els.camShot.classList.add('hidden');
      if (els.camShot.getAttribute('src')) els.camShot.removeAttribute('src');
      if (els.camShotPlaceholder) els.camShotPlaceholder.classList.remove('hidden');
      if (els.camShotDownload) els.camShotDownload.classList.add('hidden');
      if (els.camShotInfo) els.camShotInfo.textContent = '';
    }
  }

  /* 状态行：把「这次为什么没有图」写清楚，不留「已抓拍」这种含糊话 */
  if (els.camShotState) {
    if (!sh) {
      els.camShotState.textContent = '还没有发起过采集。点「抓拍一帧」会立刻在这里显示状态。';
    } else if (state === 'captured') {
      els.camShotState.textContent =
        `本次采集成功：${sh.size || '尺寸未知'} · ${((sh.bytes || 0) / 1024).toFixed(1)} KB，采集于 ${fmtTime(sh.captured_at)}` +
        (sh.board_seq ? `（板端帧号 ${sh.board_seq}）` : '');
    } else if (state === 'blocked') {
      els.camShotState.textContent = `本次没有可用画面：${sh.reason || '画面几乎无细节（全黑/纯色/被遮挡）'}`;
    } else if (state === 'failed') {
      els.camShotState.textContent = `本次采集失败：${sh.reason || '板端没有回传画面'}`;
    } else {
      els.camShotState.textContent = `正在采集：${CAM_SHOT_STATE_TEXT[state] || state}（请求于 ${fmtTime(sh.requested_at)}）`;
    }
  }

  /* 回放提示：只要在回放就显示，并写清是哪一时刻的画面 */
  if (els.camShotReplay) {
    if (replay) {
      els.camShotReplay.classList.remove('hidden');
      if (els.camShotReplayText) {
        els.camShotReplayText.textContent = '正在回放历史图像：' +
          `${fmtTime(replay.captured_at)} · ${((replay.bytes || 0) / 1024).toFixed(1)} KB · 不是本次采集`;
      }
    } else {
      els.camShotReplay.classList.add('hidden');
      if (els.camShotReplayText) els.camShotReplayText.textContent = '';
    }
  }

  if (els.camShotKeep) els.camShotKeep.textContent = String(CAM.snapshotKeep || 5);

  /* 采集记录列表：最近 N 条，每条都带自己的状态与时间 —— 上一张成功图不会因为
   * 本次失败而被重画成「本次成功」。 */
  if (els.camShotList) {
    const list = CAM.shots || [];
    if (!list.length) {
      els.camShotList.innerHTML = '<li class="shot-row shot-row-empty">还没有采集记录</li>';
    } else {
      els.camShotList.innerHTML = list.slice().reverse().map((r) => {
        const st = CAM_SHOT_STATE_TEXT[r.state] || r.state || '未知';
        const when = r.captured_at ? fmtTime(r.captured_at) : fmtTime(r.requested_at);
        const size = r.bytes ? ` · ${(r.bytes / 1024).toFixed(1)} KB` : '';
        const why = r.reason ? ` · ${escHtml(r.reason)}` : '';
        const trig = r.trigger ? ` · 触发：${escHtml(r.trigger)}` : '';
        const isReplay = !!replay && replay.shot_id === r.shot_id;
        return `<li class="shot-row ${isReplay ? 'is-replay' : ''} ${r.state === 'captured' ? 'is-ok' : (r.state === 'blocked' || r.state === 'failed') ? 'is-bad' : 'is-busy'}" data-shot-id="${escHtml(r.shot_id || '')}">` +
          `<span class="shot-when">${escHtml(when)}</span>` +
          `<span class="shot-st">${escHtml(st)}</span>` +
          `<span class="shot-meta">${escHtml((r.size || '—') + size + trig)}${why}</span>` +
          `</li>`;
      }).join('');
    }
  }
}

/* 记录行点击 = 回放那张；「回到本次」清掉回放。事件委托，列表重画也不用重绑。 */
if (els.camShotList) {
  els.camShotList.addEventListener('click', (ev) => {
    const row = ev.target && ev.target.closest ? ev.target.closest('li.shot-row') : null;
    if (!row) return;
    const id = row.getAttribute('data-shot-id');
    if (id) setCamReplay(id);
  });
}
if (els.btnCamShotLive) {
  els.btnCamShotLive.onclick = () => setCamReplay(null);
}

function renderCam() {
  if (!els.camTag) return;
  const live = CAM.streaming && CAM.hasFrame;
  /* 板端自己说摄像头不可用（esp_camera_init 失败）时，这三种状态词都是谎话，
   * 必须直接说「板端无摄像头」并给出 errno。 */
  const broken = !!CAM.camError;

  els.camTag.textContent = broken ? '板端无摄像头' : (live ? '实时' : (CAM.streaming ? '等待首帧' : '未开启'));
  els.camTag.className   = 'tag' + (broken ? ' tag-err' : (live ? ' tag-ok' : (CAM.streaming ? ' tag-warn' : '')));

  if (els.camView) {
    if (live && !broken) {
      // MJPEG：浏览器原生支持 multipart/x-mixed-replace，一个 <img> 就能看直播
      if (els.camView.getAttribute('src') !== '/api/cam.mjpg') els.camView.setAttribute('src', '/api/cam.mjpg');
      els.camView.classList.remove('hidden');
      if (els.camPlaceholder) els.camPlaceholder.classList.add('hidden');
    } else {
      if (els.camView.getAttribute('src')) els.camView.removeAttribute('src');  // 断开 MJPEG 连接
      els.camView.classList.add('hidden');
      if (els.camPlaceholder) {
        els.camPlaceholder.classList.remove('hidden');
        if (broken) {
          els.camPlaceholder.textContent =
            '摄像头没能初始化：' + camErrorText(CAM.camError) +
            '。请检查排线是否插紧、PSRAM 是否开启、SCCB 是否与 IMU 共用总线，然后点「重试初始化摄像头」。';
        } else {
          els.camPlaceholder.textContent =
            '点下方「开启实时画面」，开发板开始推送 OV2640 采集的 JPEG 帧';
        }
      }
    }
  }

  // 「重试初始化摄像头」只在板端报告不可用时出现
  if (els.btnCamRetry) els.btnCamRetry.classList.toggle('hidden', !broken);

  if (els.btnCamStart) els.btnCamStart.disabled = CAM.streaming || broken;
  if (els.btnCamStop)  els.btnCamStop.disabled  = !CAM.streaming;

  // 按需采集：每次请求一条独立记录，状态与采集时间都直说
  renderCamShot();

  if (els.camStats) {
    const rows = [
      ['状态',     live ? '实时画面' : (CAM.streaming ? '等待首帧' : '未开启')],
      ['已收帧数', CAM.frames],
      ['最新帧号', CAM.seq],
      ['分辨率',   CAM.size || '—'],
      ['单帧大小', CAM.bytes ? (CAM.bytes / 1024).toFixed(1) + ' KB' : '—'],
      ['观看者',   CAM.viewers],
    ];
    els.camStats.innerHTML = rows.map(([k, v]) =>
      `<div class="obs-cell"><span class="k">${escHtml(k)}</span><span class="v">${escHtml(String(v))}</span></div>`).join('');
  }
}

if (els.btnCamStart) els.btnCamStart.onclick = () => camControl('start');
if (els.btnCamStop)  els.btnCamStop.onclick  = () => camControl('stop');
if (els.btnCamRetry) els.btnCamRetry.onclick = () => camControl('retry');
/* 抓拍一帧：服务端会立刻返回一条采集记录（requested 或 capturing），
 * 之后状态由 GET /api/cam 推进。这里只负责「发起 + 等结果 + 如实显示」，
 * 绝不在没收到本次帧的情况下显示成功。 */
if (els.btnCamShot) els.btnCamShot.onclick = async () => {
  if (camShotPending) return;                 // 防重复点击
  camShotPending = true;
  if (els.camNote) els.camNote.textContent = '抓拍中…板端会临时切到高分辨率，拍完自动切回直播分辨率。';
  try {
    const d = await (await fetch('/api/cam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'shot', framesize: CAM_SHOT_FRAMESIZE, trigger: 'ui' }),
    })).json();
    /* 409 = 上一次采集还没出结果（单飞），这不是失败，要如实说明而不是催用户重试 */
    if (!d.ok) {
      camShotPending = false;
      const busy = d.error === 'shot_in_progress';
      if (els.camNote) {
        els.camNote.textContent = busy
          ? '上一次采集还没出结果，等它完成或失败再点。'
          : '⚠ ' + (d.note || d.error || '命令通道不可用，抓拍未送达板端。');
      }
      if (d.shot) { CAM.shot = d.shot; renderCamShot(); }
      await loadCam();
      return;
    }
    CAM.shot = d.shot || CAM.shot;
    renderCamShot();
    if (els.camNote) els.camNote.textContent = '已下发抓拍命令，等板端回传…';
    /* 轮询到终止态为止：captured / blocked / failed 都算结束。
     * 超时上限比服务端的采集窗口长一点，保证服务端先给出 failed 原因。 */
    for (let i = 0; i < 14 && camShotPending; i++) {
      await new Promise((r) => setTimeout(r, 1200));
      await loadCam();
      const st = CAM.shot && CAM.shot.state;
      if (st === 'captured' || st === 'blocked' || st === 'failed') break;
    }
    camShotPending = false;
    const st = CAM.shot && CAM.shot.state;
    if (els.camNote) {
      if (st === 'captured') els.camNote.textContent = '✅ 已采集到本次画面。';
      else if (st === 'blocked') els.camNote.textContent = '⚠ 本次没有可用画面：' + ((CAM.shot && CAM.shot.reason) || '画面不可用');
      else if (st === 'failed') els.camNote.textContent = '⚠ 本次采集失败：' + ((CAM.shot && CAM.shot.reason) || '板端未回传');
      else els.camNote.textContent = '⚠ 还在等板端回传，稍后可在下方记录里看最终状态。';
    }
  } catch (e) {
    camShotPending = false;
    if (els.camNote) els.camNote.textContent = '抓拍失败：' + e.message;
  }
};

/* 固定参数不再需要前端下发：固件默认值（cam_stream.c 的 CAM_DEF_FRAMESIZE /
 * CAM_DEF_QUALITY 与 main.c 的 s_cam_fps）就是实测最优配置，是唯一真源。
 * 前端只发 start/stop/shot，不再传任何参数 —— 避免两处配置漂移。
 * 需要临时试别的档位时用 curl 调 /api/cam 的 set（服务端保留该调试路径）。 */

// 停在摄像头页时定时刷新状态（画面本身由 MJPEG 推送，无需轮询）
setInterval(() => { if (S.page === 'cam') loadCam(); }, 3000);

/* ---------------- 第 8 周：视觉识别反馈 ----------------
 * 保底层（可用性/遮挡）由本地指标判定；拓展层（场景分类）来自真实模型。
 * 分数一律「未校准」，页面绝不写正确率，也不把场景换算成坐标/安全结论。 */
const VIS = { config: null, records: [], last: null, ask: null, cooldown: null };

const VIS_OUTCOME_TEXT = {
  ok: '已识别',
  low_score: '模型把握较低，建议重新采集',
  unknown: '模型无法判断这张画面',
  parse_failed: '模型输出无法解析，未采用',
  model_unavailable: '视觉模型不可用，仅显示本地可用性判定',
  cloud_disabled: '云端模型未启用，仅显示本地可用性判定',
  timeout: '视觉模型超时，仅显示本地可用性判定',
  blocked: '画面不可用，未调用模型',
};

const VIS_USABILITY_TEXT = {
  usable: '可用', blocked: '不可用（疑似遮挡 / 全黑）', overexposed: '不可用（过曝）',
  blurred: '不可用（模糊）', unknown: '无法判定',
};

function visTagClass(o) {
  if (o === 'ok') return 'tag tag-ok';
  if (o === 'blocked' || o === 'model_unavailable' || o === 'parse_failed') return 'tag tag-err';
  if (o === 'low_score' || o === 'unknown' || o === 'timeout' || o === 'cloud_disabled') return 'tag tag-warn';
  return 'tag';
}

function visScoreText(rec) {
  if (rec.score == null) return '—';
  return Number(rec.score).toFixed(2) + '（模型自报 · 未校准）';
}

function renderVisionRecord(rec) {
  if (!rec) return;
  VIS.last = rec;
  if (els.visTag) { els.visTag.textContent = VIS_OUTCOME_TEXT[rec.outcome] || rec.outcome; els.visTag.className = visTagClass(rec.outcome); }
  if (els.visUsability) els.visUsability.textContent = (VIS_USABILITY_TEXT[rec.usability] || rec.usability || '—') + (rec.usability_reason ? ' · ' + rec.usability_reason : '');
  if (els.visScene) els.visScene.textContent = rec.scene || '无法判断';
  if (els.visLabel) els.visLabel.textContent = rec.model_label || '—';
  if (els.visScore) els.visScore.textContent = visScoreText(rec);
  if (els.visState) {
    let s = VIS_OUTCOME_TEXT[rec.outcome] || rec.outcome;
    if (rec.outcome === 'blocked' && rec.usability_reason) s += '：' + rec.usability_reason;
    if (rec.human_label && rec.human_label.label) s += ' ｜ 人工纠正：' + rec.human_label.label;
    els.visState.textContent = s;
  }
}

function renderVisionList() {
  if (!els.visList) return;
  const list = VIS.records || [];
  if (els.visCount) els.visCount.textContent = list.length ? `${list.length} 条` : '';
  if (!list.length) { els.visList.innerHTML = '<li class="vis-rec vis-rec-empty">还没有识别记录</li>'; return; }
  els.visList.innerHTML = list.slice().reverse().slice(0, 12).map((r) => {
    const when = fmtTime(r.requested_at);
    const o = VIS_OUTCOME_TEXT[r.outcome] || r.outcome;
    const cls = r.outcome === 'ok' ? 'is-ok'
      : (r.outcome === 'blocked' || r.outcome === 'model_unavailable' || r.outcome === 'parse_failed') ? 'is-bad' : 'is-busy';
    const parts = [
      `<span class="vis-rec-time">${escHtml(when)}</span>`,
      `<span class="vis-rec-id">${escHtml(r.shot_id || '')}</span>`,
    ];
    if (r.scene && r.scene !== '无法判断') parts.push('场景：' + escHtml(r.scene));
    if (r.model_label) parts.push('模型：' + escHtml(r.model_label));
    if (r.human_label && r.human_label.label) parts.push('人工：' + escHtml(r.human_label.label));
    return `<li class="vis-rec ${cls}"><div class="vis-rec-main">${escHtml(o)}</div><div class="vis-rec-sub">${parts.join(' · ')}</div></li>`;
  }).join('');
}

async function loadVisionConfig() {
  try {
    const j = await (await fetch('/api/vision/config')).json();
    VIS.config = j;
    if (els.visPriv) els.visPriv.textContent = j.enabled
      ? '云端模型：已启用（抓拍帧会发给 ' + (j.model || 'glm-4v-flash') + '）'
      : '云端模型：未启用（只做本地可用性判定，不上传画面）';
  } catch (_) { if (els.visPriv) els.visPriv.textContent = '云端模型状态未知'; }
}

async function loadVisionRecords() {
  try {
    const j = await (await fetch('/api/vision/records')).json();
    VIS.records = j.records || [];
    renderVisionList();
    // 加载时若还没有「本次」结果，用最近一条回填结果卡，避免卡片空着（仅展示，不改状态）
    if (!VIS.last && VIS.records.length) renderVisionRecord(VIS.records[VIS.records.length - 1]);
  } catch (_) { /* 忽略 */ }
}

function currentShotId() {
  if (CAM.replay && CAM.replay.state === 'captured') return CAM.replay.shot_id;
  if (CAM.shot && CAM.shot.state === 'captured') return CAM.shot.shot_id;
  return null;
}

if (els.btnVisionInfer) els.btnVisionInfer.onclick = async () => {
  const shotId = currentShotId();
  if (!shotId) { if (els.visState) els.visState.textContent = '还没有可识别的已采集画面：先点「抓拍一帧」。'; return; }
  els.btnVisionInfer.disabled = true;
  if (els.visState) els.visState.textContent = '识别中…（本地指标 + 模型）';
  try {
    const d = await (await fetch('/api/vision/infer', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shot_id: shotId, trigger: CAM.replay ? 'replay' : 'ui' }),
    })).json();
    if (d.record) renderVisionRecord(d.record);
    if (d.ask) { VIS.ask = d.ask; renderVisionAsk(); }
    await loadVisionRecords();
  } catch (e) {
    if (els.visState) els.visState.textContent = '识别请求失败：' + e.message;
  } finally { els.btnVisionInfer.disabled = false; }
};

if (els.btnVisionRecapture) els.btnVisionRecapture.onclick = () => { if (els.btnCamShot) els.btnCamShot.click(); };

if (els.btnVisionCorrect) els.btnVisionCorrect.onclick = async () => {
  if (!VIS.last || !VIS.last.inference_id) { if (els.visState) els.visState.textContent = '先识别一次，再提交纠正。'; return; }
  const label = els.visHumanLabel ? els.visHumanLabel.value.trim() : '';
  if (!label) { if (els.visState) els.visState.textContent = '请先填写人工纠正的内容。'; return; }
  try {
    const d = await (await fetch('/api/vision/correct', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inference_id: VIS.last.inference_id, human_label: label }),
    })).json();
    if (d.ok && d.record) { renderVisionRecord(d.record); if (els.visHumanLabel) els.visHumanLabel.value = ''; }
    await loadVisionRecords();
  } catch (e) { if (els.visState) els.visState.textContent = '纠正失败：' + e.message; }
};

loadVisionConfig();
loadVisionRecords();
setInterval(() => { if (S.page === 'cam') loadVisionRecords(); }, 6000);

/* ---- 第 9 周：主动询问（画面不可用 → 是否重拍） ---- */
async function loadVisionAsk() {
  try {
    const j = await (await fetch('/api/vision/ask')).json();
    VIS.ask = j.ask || null;
    VIS.cooldown = j.cooldown || null;
    renderVisionAsk();
  } catch (_) { /* 忽略 */ }
}

function renderVisionAsk() {
  if (!els.askBanner) return;
  const a = VIS.ask;
  if (!a) { els.askBanner.classList.add('hidden'); return; }
  els.askBanner.classList.remove('hidden');
  if (els.askTitle) els.askTitle.textContent = '画面可能不可用，是否重拍？';
  if (els.askReason) {
    const when = a.created_at ? fmtTime(a.created_at) : '';
    els.askReason.textContent = `原因：${a.reason || '画面不可用'}${when ? '（' + when + ' 的采集）' : ''}`;
  }
  if (els.askNote) {
    const sec = Math.round(((VIS.config && VIS.config.ask_cooldown_ms) || 60000) / 1000);
    els.askNote.textContent = `「重拍」会再抓一张；「不用」后 ${sec} 秒内不再打扰。此询问只在本机弹出，不上传任何数据。`;
  }
}

async function respondVisionAsk(decision, via) {
  if (!VIS.ask) return;
  const askId = VIS.ask.ask_id;
  try {
    await (await fetch('/api/vision/ask/respond', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ask_id: askId, decision, via: via || 'ui', remember: decision === 'ignore' }),
    })).json();
    VIS.ask = null;
    renderVisionAsk();
    if (decision === 'confirm' && els.btnCamShot) els.btnCamShot.click();
    await loadVisionAsk();
  } catch (_) { /* 忽略 */ }
}

if (els.btnAskConfirm) els.btnAskConfirm.onclick = () => respondVisionAsk('confirm', 'ui');
if (els.btnAskIgnore) els.btnAskIgnore.onclick = () => respondVisionAsk('ignore', 'ui');
loadVisionAsk();
setInterval(() => { if (S.page === 'cam') loadVisionAsk(); }, 4000);

/* 语音口令应答：给定一段语音转写文本，若存在 pending 询问则按关键词应答（重拍/不用） */
async function visionAskByVoice(text) {
  const t = String(text || '').replace(/\s+/g, '');
  if (!t) return { acted: false };
  if (!/(重拍|再拍|拍一张|重新拍|再来一张|不用|不要|算了|忽略|取消)/.test(t)) return { acted: false };
  try {
    return await (await fetch('/api/vision/ask/voice', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: t }),
    })).json();
  } catch (_) { return { acted: false }; }
}

if (els.btnHelpAck) els.btnHelpAck.onclick = () => helpAction('ack');
if (els.btnHelpCancel) els.btnHelpCancel.onclick = () => helpAction('cancel');
if (els.btnHelpReset) els.btnHelpReset.onclick = () => helpAction('reset');

async function loadHelp() {
  try {
    const j = await (await fetch('/api/help')).json();
    HELP.channelReady = !!(j.channel && j.channel.portOpen);
    renderHelp(j.help);
  } catch (_) { /* 忽略 */ }
}

// ---------------------------------------------------------------- 自然语言助手（第 4 周）
/* 受限助手：只调用 POST /api/nl；界面只展示服务端返回的意图/工具/证据，
 * 不自行推断、不造数据。采集类请求服务端会等待设备真实结果，回复可能慢几秒。 */
let nlBusy = false;

async function loadNlCap() {
  try {
    const j = await (await fetch('/api/nl')).json();
    els.nlEngine.textContent = j.llm_configured ? 'LLM + 规则兜底' : '规则解析（LLM 未配置）';
    els.nlCap.innerHTML =
      `只对 <b>${escHtml(j.allowed_device || '当前设备')}</b> 开放两个受限工具：` +
      `<b>查看上次数据</b>（只读历史记录，保留旧时间）、<b>重新采集一次</b>（发起采集并等待真实完成证据）。` +
      ` 意图引擎：${escHtml(j.engine)}。`;
  } catch (_) {
    els.nlEngine.textContent = '服务端未连接';
  }
}

function nlBubble(cls, html) {
  const empty = els.nlChat.querySelector('.nl-empty');
  if (empty) empty.remove();
  const div = document.createElement('div');
  div.className = 'nl-msg ' + cls;
  div.innerHTML = html;
  els.nlChat.appendChild(div);
  els.nlChat.scrollTop = els.nlChat.scrollHeight;
  return div;
}

function nlEvidenceHtml(ev) {
  if (!ev) return '';
  const rows = [];
  const put = (k, v) => { if (v !== null && v !== undefined && v !== '') rows.push(`<div><span>${k}</span><b>${escHtml(String(v))}</b></div>`); };
  put('状态', ev.status);
  put('request_id', ev.request_id);
  put('回执', ev.ack_status);
  put('seq（下发前）', ev.seq_before);
  put('seq（新观测）', ev.seq_observed);
  put('记录接收时间', ev.recv_iso);
  put('完成时间', ev.completed_iso);
  if (typeof ev.age_ms === 'number') put('距今', Math.round(ev.age_ms / 1000) + ' 秒');
  if (ev.simulated) put('模拟模式', '是（未走真实设备）');
  if (ev.stale) put('数据时效', '设备当前未在上报（旧值）');
  if (ev.checks) put('校验', `到达晚于下发=${ev.checks.arrived_after_dispatch}，seq 递增=${ev.checks.seq_increased}`);
  if (!rows.length) return '';
  return `<div class="nl-ev">${rows.join('')}</div>`;
}

async function nlSend(text) {
  nlBusy = true;
  nlBubble('me', escHtml(text));
  const waiting = nlBubble('bot', '<span class="nl-thinking">处理中（采集类请求会等待设备真实结果，可能需要几秒）…</span>');
  try {
    const r = await (await fetch('/api/nl', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })).json();
    const chips = [`<span class="chip chip-intent">${escHtml(r.intent || '?')}</span>`];
    if (r.tool) chips.push(`<span class="chip chip-tool">${escHtml(r.tool)}</span>`);
    chips.push(`<span class="chip chip-engine">${escHtml(r.engine === 'llm' ? 'LLM' : '规则')}</span>`);
    // 文案来源如实标注：模型改写通过数字核对才会显示 LLM，否则是服务端模板
    if (r.tool) chips.push(`<span class="chip chip-engine">文案 ${r.reply_by === 'llm' ? 'LLM' : '模板'}</span>`);
    waiting.innerHTML =
      `<div class="nl-chips">${chips.join('')}</div>` +
      `<div class="nl-reply">${escHtml(r.reply || '(无回复)')}</div>` +
      nlEvidenceHtml(r.evidence);
  } catch (_) {
    waiting.innerHTML = '<div class="nl-reply">请求失败：服务端未响应。</div>';
  }
  els.nlChat.scrollTop = els.nlChat.scrollHeight;
  nlBusy = false;
}

if (els.nlForm) {
  els.nlForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const t = els.nlInput.value.trim();
    if (!t || nlBusy) return;
    els.nlInput.value = '';
    nlSend(t);
  });
}

// ---------------------------------------------------------------- 云端大模型自定义配置
/* 密钥只留服务端：前端只拿到脱敏值；保存/删除/测试均走 /api/nl/config。
 * 测试连接用表单当前值（不落盘），方便"先测后存"；表单留空 key 时测试要求补全。 */
function llmMsg(kind, html) {
  els.llmMsg.className = 'llm-msg ' + kind;
  els.llmMsg.innerHTML = html;
  els.llmMsg.classList.remove('hidden');
}

function llmFormParams() {
  return {
    endpoint: els.llmEndpoint.value.trim(),
    apiKey: els.llmApiKey.value.trim(),
    model: els.llmModel.value.trim(),
    timeoutMs: Number(els.llmTimeout.value) || 8000,
    replyMode: els.llmReplyMode ? els.llmReplyMode.value : 'llm',
  };
}

async function loadLlmConfig() {
  try {
    const j = await (await fetch('/api/nl/config')).json();
    if (!j.ok) throw new Error('bad response');
    els.llmStatusTag.textContent = j.configured
      ? (j.source === 'env' ? '已配置（环境变量）' : '已配置')
      : '未配置（规则解析兜底）';
    if (j.configured) {
      els.llmSavedInfo.innerHTML =
        `<span>当前：<b>${escHtml(j.model || '—')}</b></span>` +
        `<span>地址：<b>${escHtml(j.llm_host || j.endpoint || '—')}</b></span>` +
        `<span>Key：<b>${escHtml(j.apiKey_masked || '—')}</b></span>` +
        `<span>超时：<b>${escHtml(String(j.timeoutMs || 8000))} ms</b></span>` +
        `<span>文案：<b>${j.replyMode === 'template' ? '服务端模板' : '模型润色'}</b></span>`;
      els.llmSavedInfo.classList.remove('hidden');
      els.llmEndpoint.value = j.endpoint || '';
      els.llmModel.value = j.model || '';
      els.llmTimeout.value = j.timeoutMs || 8000;
      if (els.llmReplyMode) els.llmReplyMode.value = j.replyMode === 'template' ? 'template' : 'llm';
      els.llmApiKey.value = '';
      els.llmApiKey.placeholder = j.env_locked ? '由环境变量提供（界面只读）' : `已保存（${j.apiKey_masked}），修改时重新填写`;
    } else {
      els.llmSavedInfo.classList.add('hidden');
      els.llmApiKey.placeholder = 'sk-...';
    }
    const ro = !!j.env_locked;
    for (const el of [els.llmEndpoint, els.llmApiKey, els.llmModel, els.llmTimeout, els.llmReplyMode]) { if (el) el.disabled = ro; }
    els.btnLlmSave.disabled = ro;
    els.btnLlmDelete.disabled = ro;
    els.btnLlmTest.disabled = false;   // 测试允许用表单值验证环境变量是否可用
  } catch (_) {
    els.llmStatusTag.textContent = '服务端未连接';
  }
}

if (els.llmForm) {
  els.llmForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const p = llmFormParams();
    if (!p.apiKey) { llmMsg('err', '保存前请填写 <b>API Key</b>（服务端不会回显完整密钥，只存脱敏展示）。'); return; }
    els.btnLlmSave.disabled = true;
    try {
      const r = await fetch('/api/nl/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      const j = await r.json();
      if (j.ok) { llmMsg('ok', `已保存。模型 <b>${escHtml(j.model)}</b> @ ${escHtml(j.llm_host || '')}，Key <b>${escHtml(j.apiKey_masked)}</b>。`); await loadLlmConfig(); loadNlCap(); }
      else llmMsg('err', `保存失败（HTTP ${r.status}）：${escHtml(j.message || j.error || '未知错误')}`);
    } catch (e) { llmMsg('err', '保存失败：服务端未响应。'); }
    els.btnLlmSave.disabled = false;
  });

  els.btnLlmDelete.addEventListener('click', async () => {
    if (!confirm('确定删除已保存的模型配置？删除后将降级为规则解析（可用环境变量重新配置）。')) return;
    try {
      const r = await fetch('/api/nl/config', { method: 'DELETE' });
      const j = await r.json();
      if (j.ok) { llmMsg('ok', '配置已删除。' + (j.configured ? '' : '当前使用规则解析兜底。')); els.llmEndpoint.value = ''; els.llmApiKey.value = ''; els.llmModel.value = ''; els.llmTimeout.value = 8000; await loadLlmConfig(); loadNlCap(); }
      else llmMsg('err', `删除失败（HTTP ${r.status}）：${escHtml(j.message || j.error || '未知错误')}`);
    } catch (e) { llmMsg('err', '删除失败：服务端未响应。'); }
  });

  /* 拉取该 Key 实际可用的模型 id：模型名不匹配是 404 的常见真凶，
     直接点列表里的名字填进表单，避免手抄出错（区分大小写、带版本后缀/部署名）。 */
  els.btnLlmModels.addEventListener('click', async () => {
    const p = llmFormParams();
    els.btnLlmModels.disabled = true;
    els.llmModels.classList.add('hidden');
    llmMsg('ok', '正在拉取可用模型列表…');
    try {
      const r = await fetch('/api/nl/config/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      const j = await r.json();
      if (j.ok && Array.isArray(j.models) && j.models.length) {
        els.llmModels.innerHTML = `<div class="llm-models-hint">${j.models.length} 个可用模型（点击填入）：</div>`
          + j.models.map((m, i) => `<button type="button" class="llm-chip" data-m="${escHtml(String(m))}">${escHtml(String(m))}${i === 0 ? ' <span class="llm-chip-tag">推荐</span>' : ''}</button>`).join('');
        els.llmModels.classList.remove('hidden');
        els.llmModels.querySelectorAll('.llm-chip').forEach((b) => {
          b.addEventListener('click', () => { els.llmModel.value = b.getAttribute('data-m'); llmMsg('ok', `已填入模型：<b>${escHtml(els.llmModel.value)}</b>，再点“测试连接”验证。`); });
        });
        llmMsg('ok', `拉取成功：<b>${j.models.length}</b> 个模型。点列表中的名字即可填入模型名。`);
      } else {
        llmMsg('err', `拉取失败：${escHtml(j.error || j.message || '未知错误')}${j.detail ? '<br><small>' + escHtml(j.detail) + '</small>' : ''}<br><small>列表接口不可用时，请到厂商控制台复制准确的模型名。</small>`);
      }
    } catch (e) { llmMsg('err', '拉取失败：服务端未响应。'); }
    els.btnLlmModels.disabled = false;
  });

  els.btnLlmTest.addEventListener('click', async () => {
    const p = llmFormParams();
    els.btnLlmTest.disabled = true;
    llmMsg('ok', '正在测试连接…');
    try {
      const r = await fetch('/api/nl/config/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      const j = await r.json();
      if (j.ok === true && j.latencyMs !== undefined && !j.error) {
        llmMsg('ok', `连接成功：模型 <b>${escHtml(j.model || '')}</b> 响应 <b>${j.latencyMs} ms</b>。保存配置后即可用于对话推理。`);
      } else {        const urlLine = j.url ? `<br><small>实际请求：<code>${escHtml(j.url)}</code></small>` : '';
        llmMsg('err', `连接失败：${escHtml(j.error || j.message || '未知错误')}${j.detail ? '<br><small>' + escHtml(j.detail) + '</small>' : ''}${urlLine}`);
      }
    } catch (e) { llmMsg('err', '测试失败：服务端未响应。'); }
    els.btnLlmTest.disabled = false;
  });

  loadLlmConfig();
}

// ---------------------------------------------------------------- 按键说话 · 语音链路（第 5 周）
/* 链路（作业要求，顺序不可调换）：
 *   ① 板端按键录音（板载 MEMS 麦克风 / I2S → 标准 WAV，POST /api/voice/audio 上传）
 *   ② 服务端存 WAV（data/voice/<audio_id>.wav；服务端只存不算）
 *   ③ 本机浏览器播放 + Web Speech API 识别（zh-CN，硬性要求）
 *   ④ 用识别文本 POST 第 4 周 /api/nl（复用同一套受限任务，不另造规则）
 *   ⑤ speechSynthesis 播报 reply
 *   每推进一步都 POST /api/voice/state，全链状态可在服务端复核（刷新页面不丢）。
 *
 * 三条设计约束（来自课程硬性要求）：
 *   · 四段各自显示「等待 / 进行中 / 成功 / 失败」，不能拿一句「出错了」糊过去
 *   · 三个失败分支（无声 / 识别失败 / 超时）必须给中文原因 + 引导改用文字输入
 *   · 文字入口永远可用：语音全挂也能完成任务
 *
 * 已知的浏览器限制（如实写出来，而不是假装能直接喂音频）：
 *   Web Speech API 只接受「麦克风实时拾音」，没有接口能把 WAV 文件直接喂给它。
 *   所以这里是「扬声器播放这段录音 → 浏览器麦克风听到 → 识别」，播放与识别必须同时进行，
 *   期间环境要安静、音量要能听见。这一点在页面上也写明了。 */
const VOICE_STAGE_TEXT = {
  idle: '尚无语音链路',
  recorded: '已收到板端 WAV',
  transcribed: '浏览器已识别为文字',
  asr_failed: '识别失败（可改用文字输入）',
  task_running: '正在执行第 4 周 NL 任务',
  task_done: '任务已完成',
  spoken: '已在浏览器播报',
  silent: '没有检测到语音（无声或过短）',
  timeout: '链路超时（可改用文字输入）',
};

/* Web Speech API 的错误码 → 能看懂的中文原因（每条都指向下一步该怎么做）
 *
 * ★ not-allowed 有两种完全不同的成因，2026-10-30 真机踩过：
 *   ① 站点权限被拒 —— 去地址栏允许即可；
 *   ② 本机压根没有录音设备 —— 去地址栏允许一万次也没用。
 *   当时那句文案只写了 ①，实测本机 12 个录音端点全为 NOTPRESENT/UNPLUGGED、
 *   隐私策略 Allow、无企业策略、站点例外为空、走的是 127.0.0.1（安全上下文），
 *   四条权限类成因全排除，唯一断点就是「零麦克风」。故两种成因必须都写出来。 */
const VOICE_ASR_ERROR_TEXT = {
  'not-allowed': '浏览器没拿到麦克风：可能是本机没有可用的录音设备（没插麦克风/耳麦），也可能是站点麦克风权限被拒。请先确认电脑接了麦克风；若已接好，再到地址栏的站点设置里允许麦克风，然后点「重新识别这段录音」。两者都不便时，直接用下方文字输入，任务照样能完成。',
  'service-not-allowed': '浏览器策略禁止了语音识别服务（可能需要 https / localhost，或企业策略限制）。请改用下方「文字入口」输入同一句话。',
  'audio-capture': '浏览器找不到可用的麦克风，收不到声音，无法识别。请接上麦克风并允许权限，或改用文字输入。',
  'no-speech': '没有识别到语音内容：可能声音太小、环境太吵，或这段录音太短。请调大音量后点「重新识别这段录音」，或改用文字输入。',
  'network': '识别服务网络异常（Web Speech API 需要连接浏览器厂商的识别服务）。请检查网络后重试，或改用文字输入。',
  'language-not-supported': '当前浏览器不支持中文（zh-CN）识别。请改用 Chrome / Edge 打开本页，或改用文字输入。',
  'aborted': '识别被中断（可能页面切走或播放提前停止）。请点「重新识别这段录音」重试，或改用文字输入。',
};

const VOICE_SEG_LABEL = {
  record: '① 录音 · 板端按键录音（板载 MEMS 麦克风 / I2S）',
  asr: '② 识别 · 本机浏览器 Web Speech API（zh-CN）',
  task: '③ 任务执行 · 复用第 4 周 /api/nl',
  tts: '④ 播放 · 本机浏览器 speechSynthesis',
};
const VOICE_SEG_STATE = { wait: '等待', run: '进行中', done: '成功', fail: '失败' };
const VOICE_SEG_ORDER = ['record', 'asr', 'task', 'tts'];

/* 历史事件名 → 中文说明（与 server.js 的 VOICE_STAGES 一一对应） */
const VOICE_EVENT_TEXT = {
  recorded: '板端 WAV 已上传 · 服务端已落盘',
  transcribed: '浏览器识别成功',
  asr_failed: '浏览器识别失败',
  task_running: '已交给第 4 周 /api/nl',
  task_done: '任务执行完成',
  spoken: '浏览器已播报',
  silent: '没有检测到语音（未进入识别）',
  timeout: '链路超时',
  cancelled: '已取消（用户中途停止）',
  // 这两条是第 6 周的事件（只有 ev）：漏掉就会在历史里显示成「未知事件」
  late_result_dropped: '已取消链路的迟到结果（已丢弃，未执行也未播报）',
  clarify_used: '用上一轮的候选澄清后重跑',
  // 下面这些是「事件记录」（只有 ev，没有 stage），漏掉就会显示成「未知事件」
  transcribed_local: '本机离线识别成功（录音未上传）',
  local_asr_empty: '本机离线识别没听出内容',
  local_asr_error: '本机离线识别出错',
  cloud_asr_failed: '云端转写失败（已回退本机识别）',
  received_via_serial: 'WAV 经 USB 串口回传完成',
  serial_rx_error: '串口回传出错（分块丢失或超时）',
};

const VOICE = {
  state: null,          // 服务端最近一次全链快照（GET /api/voice/state 原样）
  hist: [],             // 最近 50 条事件（折叠时只用来算摘要，展开才渲染）
  lastAudioId: null,    // 已接管过的 audio_id：避免轮询把同一段录音反复处理
  busy: false,          // 本机链路正在跑（播放 / 识别 / 任务 / 播报）
  /* 第 6 周：链路 id 与取消。rid 由本页生成并随每次状态推进上报 ——
   * 服务端靠它把「已取消的那一次」的迟到结果认出来，页面靠它把
   * 「上一次的回复晚到」挡在渲染之外（两者缺一，都会出现「取消了还在动」）。 */
  rid: null,
  t0: 0,                // 本次链路起点（时序：到站 → 首次反馈 → 任务完成）
  firstFeedbackMs: null,
  cancelled: false,
  cancelReason: '',
  seg: {
    record: { st: 'wait', text: '' },
    asr: { st: 'wait', text: '' },
    task: { st: 'wait', text: '' },
    tts: { st: 'wait', text: '' },
  },
};

function voiceNote(text) {
  if (els.voiceNote) els.voiceNote.textContent = text;
}

/* 停止口令（第 6 周）：说出来就等于点了「停止」。
 * 只匹配开头，避免「取消上次那个任务」这种正常句子被误判成停止指令。 */
const VOICE_STOP_WORDS = /^(?:停(?:止|下|一下)?|取消|别播了|不用了|安静|闭嘴|够了)/;

/** 生成一次链路的 request_id：vr-YYYYMMDD-HHMMSS-mmm-随机四位数 */
function voiceNewRequestId() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `vr-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
    + `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
    + `-${p(d.getMilliseconds(), 3)}-${p(Math.floor(Math.random() * 10000), 4)}`;
}

/** 会话标签：澄清上下文按它隔离（一个标签页一份，不串到别人那儿） */
function voiceSessionId() {
  try {
    let s = localStorage.getItem('s3eye.voiceSession');
    if (!s) {
      s = 'vs-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
      localStorage.setItem('s3eye.voiceSession', s);
    }
    return s;
  } catch (_) { return null; }   // 隐私模式下 localStorage 可能不可用，降级为「每次都反问」
}

/** 这次链路还该不该继续：已取消，或已经被新的链路取代 */
function voiceStale(rid) {
  return VOICE.cancelled || (!!rid && VOICE.rid !== rid);
}

function voiceDurLabel(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return '—';
  return (Number(ms) / 1000).toFixed(2) + ' 秒';
}

function voiceBytesLabel(b) {
  if (b == null || !Number.isFinite(Number(b))) return '—';
  const n = Number(b);
  return n >= 1024 ? `${(n / 1024).toFixed(1)} KB（${n} B）` : `${n} B`;
}

/* 旧快照判定：服务端只保留「最后一条」语音快照，隔了几天再打开页面，
 * 它会照原样把当时的失败状态画出来 —— 用户就会以为刚刚又失败了（2026-11-12
 * 实际发生：页面弹出 13 天前那条 asr_failed）。规则：超过 10 分钟一律按历史渲染，
 * 不弹失败横幅、不占四段链路的当前状态。 */
const VOICE_STALE_MS = 10 * 60 * 1000;

function voiceSnapshotIsStale(sv) {
  if (!sv || !sv.received_at) return false;
  const age = Date.now() - Number(sv.received_at);
  return Number.isFinite(age) && age > VOICE_STALE_MS;
}
/* 链路自检：把「录音为什么没到页面」直接摊开说清楚。
 *
 * 真实成因（2026-11-12 实测）：录音在板端完成后**不是走 USB 串口**，而是板端用 WiFi
 * 发 HTTP 到本机服务端。板端 WiFi 没连上时，固件在 wifi_wait(0) 失败处直接 return，
 * 既不传 WAV、也不计 upload_fail —— 服务端 upload_ok=0 / upload_fail=0，页面一片安静，
 * 用户只能猜「是不是没录上」。所以必须把板端在线、上行计数、WiFi 信号摆出来。 */
function captureLink(fields) {
  if (!fields || typeof fields !== 'object') return;
  let touched = false;
  for (const k of ['upload_ok', 'upload_fail', 'upload_skip', 'rssi', 'rec', 'up']) {
    const v = fields[k];
    if (v !== undefined && v !== null && Number.isFinite(Number(v))) { S.link[k] = Number(v); touched = true; }
  }
  if (touched) { renderVoiceLink(); renderVoiceHero(); }
}

/** 渲染链路自检四项：板端 / 上传通道 / 板端 WiFi / 最近一次录音 */
function renderVoiceLink() {
  if (!els.voiceLinkBoard) return;
  const online = !!S.connected;
  const transport = S.transport === 'wifi' ? 'WiFi' : S.transport === 'serial' ? '串口' : '';
  const ok = S.link.upload_ok, bad = S.link.upload_fail, rssi = S.link.rssi, skipped = S.link.upload_skip;

  els.voiceLinkBoard.textContent = online
    ? ('在线' + (transport ? ' · ' + transport : '') + (S.live ? '' : '（暂无数据）'))
    : '离线（没检测到开发板）';

  let upload = '未知（还没有板端数据）';
  if (ok !== null || bad !== null) {
    const n1 = ok || 0, n2 = bad || 0;
    if (n1 + n2 === 0) {
      upload = (skipped || 0) > 0
        ? `尚未上传过（板端 WiFi 未连，已跳过 ${skipped} 帧）`
        : '尚未上传过（板端 WiFi 未连时 WAV 传不上来）';
    }
    else if (n1 > 0 && n2 === 0) upload = `正常 · 成功 ${n1} 次`;
    else if (n1 === 0) upload = `异常 · 失败 ${n2} 次`;
    else upload = `成功 ${n1} 次 / 失败 ${n2} 次`;
  }
  els.voiceLinkUpload.textContent = upload;

  let wifi = '未知';
  if (rssi !== null) wifi = Number(rssi) === 0 ? '未连接（录音无法上传）' : `${rssi} dBm`;
  els.voiceLinkWifi.textContent = wifi;

  const sv = VOICE.state;
  if (sv && sv.has_audio && sv.audio_id) {
    els.voiceLinkLast.textContent = `${voiceDurLabel(sv.duration_ms)} · ${voiceBytesLabel(sv.bytes)}`
      + (sv.received_at ? ' · ' + fmtTime(sv.received_at) : '')
      + (voiceSnapshotIsStale(sv) ? `（历史 · ${voiceAgoText(sv.received_at)}）` : '');
  } else {
    els.voiceLinkLast.textContent = '还没收到过录音';
  }

  let tag = '等待录音', cls = 'tag';
  if (!online) { tag = '板端离线'; cls = 'tag tag-warn'; }
  else if (rssi !== null && Number(rssi) === 0) { tag = '板端 WiFi 未连'; cls = 'tag tag-warn'; }
  else if ((ok || 0) > 0) { tag = '链路正常'; cls = 'tag tag-ok'; }
  else if (bad) { tag = '上传异常'; cls = 'tag tag-warn'; }
  if (els.voiceLinkTag) { els.voiceLinkTag.textContent = tag; els.voiceLinkTag.className = cls; }
}

/* ================= 决策卡：一眼看懂「现在在不在录音、有没有文字」 =================
 * 数据来源有两条，都是真实上报，前端不编造：
 *   · rec / up   —— 板端每帧上报（约 10Hz），实时反映「正在录音 / 正在回传」；
 *   · stage      —— 服务端语音快照（recorded → transcribed → …），反映链路进展。
 * 以前这两件事全靠用户猜：页面只有一张「四段链路」，录音中没有任何变化，
 * 用户根本不知道该不该说话。 */
let vxRecStart = 0;
let vxTimerId = null;

function voiceHeroStopTimer() {
  if (vxTimerId) { clearInterval(vxTimerId); vxTimerId = null; }
  vxRecStart = 0;
  if (els.vxTimer) els.vxTimer.textContent = '';
}

function voiceHeroStartTimer() {
  if (vxTimerId) return;
  vxRecStart = Date.now();
  const tick = () => {
    if (!els.vxTimer) return;
    const s = (Date.now() - vxRecStart) / 1000;
    els.vxTimer.textContent = s.toFixed(1) + 's';
  };
  tick();
  vxTimerId = setInterval(tick, 100);
}

function voiceHeroSteps(rec, up, st) {
  if (!els.vxSteps) return;
  const done = { record: false, upload: false, asr: false, text: false };
  const run = { record: false, upload: false, asr: false, text: false };
  if (rec) { run.record = true; }
  else if (up) { done.record = true; run.upload = true; }
  else if (st === 'recorded') { done.record = true; done.upload = true; run.asr = true; }
  else if (st === 'transcribed' || st === 'task_running' || st === 'task_done' || st === 'spoken') {
    done.record = done.upload = done.asr = true; run.text = st !== 'spoken';
  } else if (st === 'asr_failed' || st === 'silent' || st === 'timeout') { done.record = true; done.upload = true; }
  els.vxSteps.querySelectorAll('[data-step]').forEach((el) => {
    const k = el.getAttribute('data-step');
    el.classList.toggle('is-done', !!done[k]);
    el.classList.toggle('is-run', !!run[k]);
  });
}

/** 顶部决策卡 + 大字文字卡 */
function renderVoiceHero() {
  if (!els.vxState) return;
  const conn = !!S.connected;
  const rec = S.link.rec === 1;
  const up = S.link.up === 1;
  const sv = VOICE.state || {};
  const st = sv.stage || 'idle';
  const stale = voiceSnapshotIsStale(sv) && st !== 'idle';

  let tag = '待机', tagCls = 'tag', state = '', hint = '', dot = '';

  if (!conn) {
    tag = '板端离线'; tagCls = 'tag tag-warn';
    state = '没检测到开发板';
    hint = '用 USB 线把开发板接到这台电脑，页面会自动连上，不用重启服务端。';
  } else if (rec) {
    tag = '正在录音'; tagCls = 'tag tag-rec';
    state = '正在录音（板端指示灯常亮）';
    hint = '现在对着开发板说话；说完再按一次 PLAY 键结束，会自动回传并识别成文字。';
    dot = 'is-rec';
  } else if (up) {
    tag = '回传中'; tagCls = 'tag tag-busy';
    state = '录音已结束，正在把 WAV 传回电脑';
    hint = '板端指示灯快闪；传完会自动识别，不需要点任何按钮。';
    dot = 'is-busy';
  } else if (st === 'recorded' && !stale) {
    tag = '已收到录音'; tagCls = 'tag tag-busy';
    state = '录音已到电脑，正在识别成文字';
    hint = '本机离线识别一般 1~3 秒出结果。';
    dot = 'is-busy';
  } else if (!stale && (st === 'transcribed' || st === 'task_running' || st === 'task_done' || st === 'spoken')) {
    tag = '已识别'; tagCls = 'tag tag-ok';
    state = '已识别出文字，见下方「识别出的文字」';
    hint = sv.transcript ? '如果不是你说的内容，靠近一点、说慢一点再录一次。' : '这段录音没听出内容，可以再录一次。';
    dot = 'is-ok';
  } else if (!stale && (st === 'asr_failed' || st === 'silent')) {
    tag = '没听清'; tagCls = 'tag tag-warn';
    state = st === 'silent' ? '这段录音里没有声音' : '这次没识别出文字';
    hint = '靠近开发板、说话声音大一点，再长按 PLAY 键 2 秒重录。';
  } else if (!stale && st === 'timeout') {
    tag = '超时'; tagCls = 'tag tag-warn';
    state = '这次链路超时了';
    hint = '可以直接重录一次；如果反复超时，看下面「链路自检」里的板端 WiFi 与上传计数。';
  } else {
    tag = '待机';
    state = '待机 · 等你按键';
    hint = '长按开发板上的 PLAY 键 2 秒开始录音，说完再按一次结束。';
    if (stale) hint = '下面是上一段录音的历史记录，不是现在；要录音请长按 PLAY 键 2 秒。';
  }

  if (els.vxTag) { els.vxTag.textContent = tag; els.vxTag.className = tagCls; }
  els.vxState.textContent = state;
  els.vxHint.textContent = hint;
  if (els.vxDot) els.vxDot.className = 'vx-dot' + (dot ? ' ' + dot : '');
  if (rec) voiceHeroStartTimer(); else voiceHeroStopTimer();
  voiceHeroSteps(rec, up, stale ? 'idle' : st);

  /* 大字文字卡 */
  const hasText = !!(sv.transcript && String(sv.transcript).trim());
  if (els.vxText) {
    els.vxText.textContent = hasText ? sv.transcript : (rec ? '正在录音，说完再按一次 PLAY 键。' : '还没有识别到文字。');
    els.vxText.className = 'vx-text' + (hasText ? '' : ' vx-empty');
  }
  if (els.vxTextMeta) {
    if (hasText) {
      const eng = sv.asr_engine === 'local_windows_asr' ? '本机离线识别'
        : sv.asr_engine === 'vosk' ? '本机离线识别（Vosk）'
        : sv.asr_engine === 'browser_speech' ? '浏览器识别（Web Speech）'
        : /^cloud:/.test(String(sv.asr_engine || '')) ? '云端识别（智谱 GLM-ASR）'
        : (sv.asr_engine || '识别');
      // 云端失败后由本机兜底出文字：引擎标签后面如实带一句，避免「云端额度/计费问题」被悄悄掩盖
      const fb = sv.asr_fallback_reason ? ' · 云端失败已回退' : '';
      els.vxTextMeta.textContent = eng + fb + (sv.received_at ? ' · ' + fmtClock(sv.received_at) : '');
      els.vxTextMeta.className = 'tag tag-ok';
      els.vxTextMeta.title = sv.asr_fallback_reason ? String(sv.asr_fallback_reason) : '';
    } else {
      els.vxTextMeta.textContent = rec ? '录音中' : '等待录音';
      els.vxTextMeta.className = 'tag';
      els.vxTextMeta.title = '';
    }
  }
}

/** 带超时的 JSON 请求：超时由 AbortController 触发，抛出的错误 name === 'AbortError' */async function voiceFetchJson(url, opts, timeoutMs) {  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs || 8000);
  try {
    const r = await fetch(url, Object.assign({}, opts || {}, { signal: ac.signal }));
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

function voiceSegReset() {
  for (const k of VOICE_SEG_ORDER) VOICE.seg[k] = { st: 'wait', text: '' };
}

function voiceSetSeg(key, st, text) {
  if (!VOICE.seg[key]) VOICE.seg[key] = { st: 'wait', text: '' };
  VOICE.seg[key] = { st, text: text || '' };
}

function renderVoiceSegments() {
  if (!els.voiceSegments) return;
  els.voiceSegments.innerHTML = VOICE_SEG_ORDER.map((k) => {
    const s = VOICE.seg[k] || { st: 'wait', text: '' };
    const cls = s.st === 'done' ? 'done' : s.st === 'run' ? 'active' : s.st === 'fail' ? 'fail' : '';
    const state = VOICE_SEG_STATE[s.st] || '';
    return `<li class="${cls}"><span class="st-time">${escHtml(state)}</span>`
      + escHtml(VOICE_SEG_LABEL[k]) + (s.text ? ' · ' + escHtml(s.text) : '') + '</li>';
  }).join('');
}

/** 失败横幅：三个必达分支（无声 / 识别失败 / 超时）各有明确中文标题与下一步引导 */
const VOICE_FAIL_KIND = {
  silent: {
    title: '没有检测到语音',
    desc: (reason) => `${reason || '这段录音基本无声或太短，未进入识别。'} 处理建议：靠近板载麦克风、按住按键把一句话说完再松开，重录一次；也可以直接用下方「文字入口」输入同一句话。`,
  },
  asr_failed: {
    title: '识别失败（可改用文字输入）',
    /* 2026-10-30 修正：原文只说「确认麦克风已授权」，但真实成因有一半是「本机根本没有
     * 录音设备」（实测本机 12 个录音端点全 NOTPRESENT/UNPLUGGED），照那句话做永远修不好。
     * 现在把两种成因分开写，并各自给出真正能做的动作。 */
    desc: (reason) => `${reason || '浏览器没能识别出这段录音的内容。'} 处理建议：先确认本机接了麦克风（没接就插一个耳麦，识别靠麦克风听扬声器放出来的录音）；已接好的话再到地址栏的站点设置里允许麦克风，然后点「重新识别这段录音」。两者都不便时，直接用下方「文字入口」输入同一句话，任务照样能完成。`,
  },
  timeout: {
    title: '链路超时（可改用文字入口）',
    desc: (reason) => `${reason || '链路某一步等待超时。'} 处理建议：等采集类请求结束后重试；如果反复超时，直接用下方「文字入口」输入同一句话，避免一直等。`,
  },
  task_failed: {
    title: '任务执行失败（可改用文字输入）',
    desc: (reason) => `${reason || '识别已经成功，但把文本交给 /api/nl 时失败了。'} 处理建议：稍后点「重新识别这段录音」重试；也可以直接把这句话打进下方「文字入口」，任务照样能完成。`,
  },
  /* 第 6 周：停止不是失败，但同样要让用户一眼看到「这次没走完」，
   * 并且明确写清「结果已丢弃」，否则他分不清是停了还是还在后台跑。 */
  cancelled: {
    title: '已停止（本次结果已丢弃）',
    desc: (reason) => `${reason || '你在链路中途点了停止。'} 已做的动作：停掉识别/播放/播报、通知服务端登记这次 request_id。要重新来一遍：长按 PLAY 键 2 秒重新录音，或直接用下方「文字入口」。`,
  },
};

function renderVoiceFailure(stage, reason) {
  if (!els.voiceFailure) return;
  const kind = VOICE_FAIL_KIND[stage];
  if (!kind) { els.voiceFailure.classList.add('hidden'); return; }
  els.voiceFailure.classList.remove('hidden');
  els.voiceFailure.className = 'help-alert warn';
  if (els.voiceFailureTitle) els.voiceFailureTitle.textContent = kind.title;
  if (els.voiceFailureDesc) els.voiceFailureDesc.textContent = kind.desc(reason);
  if (els.voiceFailureIcon) els.voiceFailureIcon.textContent = stage === 'timeout' ? '⏱' : '!';
}

function renderVoiceFacts(sv) {
  const d = sv || {};
  if (els.voiceDurText) els.voiceDurText.textContent = voiceDurLabel(d.duration_ms);
  if (els.voiceBytesText) els.voiceBytesText.textContent = voiceBytesLabel(d.bytes);
  if (els.voiceSrcText) els.voiceSrcText.textContent = '板载麦克风（I2S）';
}

function voiceEventRow(e) {
  const t = e.at || e.updated_at ? fmtClock(e.at || e.updated_at) : '—';
  // 目录里的记录有两种形状：状态快照（有 stage/status）与事件流水（只有 ev），
  // 两种都要能查到中文，否则事件流水全部退化成「未知事件」。
  const key = e.stage || e.status || e.ev;
  const label = VOICE_EVENT_TEXT[key] || key || '未知事件';
  const extra = [];
  if (e.transcript) extra.push(`「${e.transcript}」`);
  else if (typeof e.detail === 'string' && e.detail) extra.push(`「${e.detail}」`);
  if (e.reply) extra.push(`intent=${e.intent || '—'} · ${e.reply}`);
  if (e.reason) extra.push(e.reason);
  if (e.audio_id) extra.push(e.audio_id);
  const failKeys = ['asr_failed', 'silent', 'timeout', 'local_asr_empty', 'local_asr_error', 'serial_rx_error'];
  const cls = failKeys.includes(key) ? 'fail' : '';
  return { cls, text: `${escHtml(label)}` + (extra.length ? ' · ' + escHtml(extra.join(' · ')) : ''), t, key };
}

/**
 * 历史语音事件：默认折叠。
 * 之前把 50 条全部铺在页面上，占掉大半个屏幕；现在只露一行「最近发生了什么」，
 * 展开后列表内部滚动（max-height），页面高度不再随事件条数增长。
 */
function renderVoiceHistory(hist) {
  if (!els.voiceHistory) return;
  const list = Array.isArray(hist) ? hist : [];
  VOICE.hist = list;
  const rows = list.slice().reverse().map(voiceEventRow);
  const fails = rows.filter((r) => r.cls === 'fail').length;
  if (els.voiceHistoryCount) {
    els.voiceHistoryCount.textContent = list.length
      ? `${list.length} 条${fails ? ` · 失败 ${fails}` : ''}`
      : '—';
  }
  if (els.voiceHistSummary) {
    const latest = rows[0];
    els.voiceHistSummary.textContent = latest
      ? `最近：${latest.t} ${latest.text.replace(/<[^>]+>/g, '')}`
      : '最近：尚无语音事件';
  }
  if (!list.length) {
    els.voiceHistory.innerHTML = '<div class="obs-empty">尚无语音事件。</div>';
    return;
  }
  // 折叠时不渲染 50 行 DOM，展开才画（保持页面轻）
  if (els.voiceHistBox && !els.voiceHistBox.open) {
    els.voiceHistory.innerHTML = '';
    return;
  }
  els.voiceHistory.innerHTML = `<ol class="steps">${rows
    .map((r) => `<li class="${r.cls}"><span class="st-time">${r.t}</span>${r.text}</li>`)
    .join('')}</ol>`;
}

if (els.voiceHistBox) {
  els.voiceHistBox.addEventListener('toggle', () => {
    if (els.voiceHistBox.open) renderVoiceHistory(VOICE.hist);
    else if (els.voiceHistory) els.voiceHistory.innerHTML = '';
  });
}

/** 服务端快照 → 四段状态（用于刷新后恢复，以及非本机推进的阶段） */
function voiceApplyStageToSegments(sv) {
  const st = sv && sv.stage;
  voiceSegReset();
  renderVoiceFailure(null);
  if (!st || st === 'idle') { renderVoiceSegments(); return; }
  const durTxt = `${voiceDurLabel(sv.duration_ms)} · ${voiceBytesLabel(sv.bytes)} · 板载麦克风`;

  // 历史快照：只做记录展示，绝不按当前链路推进（否则会弹几天前的失败横幅）
  if (voiceSnapshotIsStale(sv)) {
    voiceSetSeg('record', 'done', `${durTxt} · ${voiceAgoText(sv.received_at)}（历史）`);
    voiceSetSeg('asr', 'wait', '历史记录：不按当前链路推进');
    voiceSetSeg('task', 'wait', '—');
    voiceSetSeg('tts', 'wait', '—');
    renderVoiceSegments();
    voiceNote(`上面是 ${voiceAgoText(sv.received_at)} 的历史录音，不代表当前状态；当前请以上方「链路自检」为准。`);
    return;
  }
  const trTxt = sv.transcript ? `识别文本：「${sv.transcript}」` : '识别成功';
  const taskTxt = sv.reply ? `intent=${sv.intent || '—'} · ${sv.reply}` : '任务完成';
  const reason = sv.reason || '';

  voiceSetSeg('record', 'done', durTxt);
  if (st === 'recorded') {
    voiceSetSeg('asr', 'wait', '等待浏览器识别（若未自动开始，点「重新识别这段录音」）');
  } else if (st === 'transcribed') {
    voiceSetSeg('asr', 'done', trTxt);
    voiceSetSeg('task', 'wait', '等待交给 /api/nl');
  } else if (st === 'task_running') {
    voiceSetSeg('asr', 'done', trTxt);
    voiceSetSeg('task', 'run', '正在执行');
  } else if (st === 'task_done') {
    voiceSetSeg('asr', 'done', trTxt);
    voiceSetSeg('task', 'done', taskTxt);
    voiceSetSeg('tts', 'wait', '等待播报（可点「再播报一次」）');
  } else if (st === 'spoken') {
    voiceSetSeg('asr', 'done', trTxt);
    voiceSetSeg('task', 'done', taskTxt);
    voiceSetSeg('tts', 'done', '已在本机浏览器播报');
  } else if (st === 'asr_failed') {
    voiceSetSeg('asr', 'fail', reason || '识别失败');
    voiceSetSeg('task', 'wait', '未执行（识别没通过）');
    voiceSetSeg('tts', 'wait', '未执行');
    renderVoiceFailure('asr_failed', reason);
  } else if (st === 'silent') {
    voiceSetSeg('record', 'fail', reason || '没有检测到语音');
    voiceSetSeg('asr', 'wait', '未进入识别（这段录音没有语音）');
    voiceSetSeg('task', 'wait', '未执行');
    voiceSetSeg('tts', 'wait', '未执行');
    renderVoiceFailure('silent', reason);
  } else if (st === 'timeout') {
    // 超时发生在哪一段：用服务端已留下的证据倒推
    if (!sv.transcript) {
      voiceSetSeg('asr', 'fail', reason || '识别超时');
      voiceSetSeg('task', 'wait', '未执行');
      voiceSetSeg('tts', 'wait', '未执行');
    } else if (!sv.reply) {
      voiceSetSeg('asr', 'done', trTxt);
      voiceSetSeg('task', 'fail', reason || '任务执行超时');
      voiceSetSeg('tts', 'wait', '未执行');
    } else {
      voiceSetSeg('asr', 'done', trTxt);
      voiceSetSeg('task', 'done', taskTxt);
      voiceSetSeg('tts', 'fail', reason || '播报超时');
    }
    renderVoiceFailure('timeout', reason);
  }
  renderVoiceSegments();
}

/** 应用一份服务端快照。doSegs=false 时只更新总状态/事实/历史，不覆盖进行中的四段。 */
function voiceApplySnapshot(sv, doSegs) {
  if (!sv) return;
  VOICE.state = sv;
  const st = sv.stage || 'idle';
  const stale = voiceSnapshotIsStale(sv) && st !== 'idle';
  if (els.voiceStageTag) {
    if (stale) {
      els.voiceStageTag.textContent = `历史记录 · ${voiceAgoText(sv.received_at)}（不是当前状态）`;
      els.voiceStageTag.className = 'tag';
    } else {
      els.voiceStageTag.textContent = sv.stage_text || VOICE_STAGE_TEXT[st] || st;
      els.voiceStageTag.className = 'tag'
        + (st === 'spoken' ? ' tag-ok' : (st === 'asr_failed' || st === 'silent' || st === 'timeout') ? ' tag-warn' : '');
    }
  }
  // 导航红点：有新录音待处理时提示（与求助红点同一套样式）
  if (els.voiceBadge) els.voiceBadge.classList.toggle('hidden', stale || st !== 'recorded');

  renderVoiceFacts(sv);
  renderVoiceLink();   // 「最近一次录音」取自服务端快照，随每次快照刷新
  renderVoiceHero();   // 顶部决策卡：现在在不在录音 / 有没有文字

  // 音频来源与运行位置一律以服务端快照为准（前端不自己编造）
  if (els.voiceSrcAudio && sv.audio_source_text) els.voiceSrcAudio.textContent = sv.audio_source_text;
  if (els.voiceSrcAsr && sv.asr_runs_on_text) els.voiceSrcAsr.textContent = sv.asr_runs_on_text;
  if (els.voiceSrcTts && sv.tts_runs_on_text) els.voiceSrcTts.textContent = sv.tts_runs_on_text;
  if (els.voiceAudioDir && sv.audio_dir) els.voiceAudioDir.textContent = sv.audio_dir;
  if (els.voiceEventsFile && sv.events_file) els.voiceEventsFile.textContent = sv.events_file;

  if (els.voiceDownload) {
    if (sv.has_audio && sv.audio_url) {
      els.voiceDownload.href = sv.download_url || sv.audio_url;
      els.voiceDownload.download = (sv.audio_id || 'voice') + '.wav';
      els.voiceDownload.classList.remove('hidden');
    } else {
      els.voiceDownload.classList.add('hidden');
    }
  }

  renderVoiceHistory(sv.history);

  if (doSegs && !VOICE.busy) voiceApplyStageToSegments(sv);

  // 发现新录音 → 接管本条链路（轮询/WS 都可能触发，用 lastAudioId 去重）
  // 只在「语音」页自动接管：否则用户在别的页面时突然外放录音会很困惑；
  // 不在语音页时只点亮导航红点，回到语音页再用「开始处理 / 重新识别」按钮接管。
  if (!VOICE.busy && st === 'recorded' && sv.audio_id && sv.audio_id !== VOICE.lastAudioId
      && S.page === 'voice') {
    voiceStartChain(sv.audio_id);
  }
}

/** 轮询：服务端始终是四段状态的唯一真源，前端只做推进与展示 */
async function voicePoll() {
  if (VOICE.busy) return;
  try {
    const sv = await voiceFetchJson('/api/voice/state', null, 6000);
    if (sv && sv.ok !== false) voiceApplySnapshot(sv, true);
  } catch (_) { /* 服务端未起：静默，UI 保持现状 */ }
}

/** 推进阶段：POST /api/voice/state；失败不影响主链路（服务端不可达时页面仍继续走） */
async function voicePostState(body) {
  const b = Object.assign({}, body);
  if (VOICE.rid && b.request_id === undefined) b.request_id = VOICE.rid;
  /* 已取消：除了「取消」本身与「新录音」之外，任何阶段推进都不再发。
   * 发了也会被服务端按旧 request_id 拒掉，但少一次无意义的往返与一条误导日志。 */
  if (VOICE.cancelled && b.stage !== 'cancelled' && b.stage !== 'recorded') return false;
  try {
    const j = await voiceFetchJson('/api/voice/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(b),
    }, 6000);
    if (j && j.voice) voiceApplySnapshot(j.voice, false);
    return !!(j && j.ok);
  } catch (_) { return false; }
}

/* 停止（第 6 周）：立即停掉本页在跑的动作 + 如实上报 cancelled。
 * 三件必须一起做：① 停本机动作（识别/播放/播报）② 报服务端登记 rid
 * ③ 把四段状态标成「已停止」—— 只做①②，页面仍显示「正在识别」，用户会以为没停。 */
async function voiceCancel(reasonText) {
  const why = reasonText || '用户点了停止';
  if (VOICE.cancelled) return;
  const rid = VOICE.rid;
  VOICE.cancelled = true;
  VOICE.cancelReason = why;
  try { if (VOICE.asrObj && typeof VOICE.asrObj.abort === 'function') VOICE.asrObj.abort(); } catch (_) {}
  try { if (els.voicePlayer && !els.voicePlayer.paused) els.voicePlayer.pause(); } catch (_) {}
  try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
  for (const k of ['record', 'asr', 'task', 'tts']) {
    const cur = VOICE.seg[k];
    if (!cur || cur.st === 'wait') continue;
    if (cur.st === 'run') voiceSetSeg(k, 'fail', '已停止');
  }
  renderVoiceSegments();
  renderVoiceFailure('cancelled', `${why}。已停在当前这一步：识别、任务与播报都不会再继续，本次结果按规则丢弃。`);
  voiceNote(`已停止（${why}）。要重新来一遍，长按 PLAY 键 2 秒重新录音，或用下方文字入口。`);
  await voicePostState({ stage: 'cancelled', reason: why, audio_id: VOICE.lastAudioId || null, request_id: rid });
}

/** 回到待机（第 6 周）：把「已停止 / 失败」的页面痕迹清干净，让用户能立刻再试一次。
 * 只改前端状态 —— 服务端那条 cancelled 是真发生过的事实，不回头改写它。
 * 清 rid 是必要的：旧链路之后回来的任何东西都会被 voiceStale() 判成过期。 */
function voiceToIdle() {
  VOICE.cancelled = false;
  VOICE.cancelReason = null;
  VOICE.rid = null;
  VOICE.t0 = 0;
  VOICE.firstFeedbackMs = null;
  VOICE.busy = false;
  VOICE.asrObj = null;
  voiceSegReset();
  renderVoiceSegments();
  renderVoiceFailure(null);
  voiceNote('已回到待机。长按 PLAY 键 2 秒开始录音，或用下方文字入口。');
  renderVoiceHero();
}

/* 录音设备判定（纯函数，只依赖入参 —— 便于静态契约测试直接求值验证）。
 *
 * 为什么需要它：Web Speech API 在「没有麦克风」和「权限被拒」两种情况下报的都是
 * not-allowed，页面无法事后区分。所以必须在启动识别**之前**主动看一眼设备列表。
 * Chrome 在未授权时会隐藏 device.label，但 kind 一定会给，故只能按 kind 判定。 */

/* 识别前的设备自检。拿不到设备列表（旧浏览器 / 无 mediaDevices）时**不阻断**，
 * 交回 Web Speech API 自己报错 —— 宁可少一层判断，也不要在能用的机器上误拦。 */
async function voiceProbeMic() {
  try {
    const md = navigator.mediaDevices;
    if (!md || typeof md.enumerateDevices !== 'function') {
      return { ok: true, skipped: 'no_media_devices' };
    }
    const devices = await md.enumerateDevices();
    return voiceMicVerdict(devices);
  } catch (e) {
    return { ok: true, skipped: 'enumerate_failed', detail: (e && e.message) || String(e) };
  }
}

/* 本机离线引擎的可读名字（服务端在 /api/voice/state 的 asr.local_engine 里告诉我们用的是哪条） */
function voiceLocalEngineLabel(cfg) {
  if (cfg && cfg.local_engine === 'vosk') return '本机离线识别（Vosk 中文模型）';
  if (cfg && cfg.local_engine === 'windows_system_speech') return '本机离线识别（Windows 自带）';
  return '本机离线识别';
}

/* 服务端转写（降级路径）：把这段 WAV 的 audio_id 交给服务端，由服务端调识别接口。
 *
 * 为什么需要：Web Speech API 只能听麦克风，没有接口能直接喂一段 WAV。
 * 本机没有麦克风时（2026-10-30 实测 12 个录音端点全不可用），
 * 「扬声器外放 → 麦克风听回」这条路物理上走不通，必须换一条不依赖本机声卡的识别路径。
 * 有麦克风的机器仍然优先走 Web Speech（课程 §12 要求），本函数只在缺设备时被调用。 */
async function voiceTranscribeServer(audioId) {
  try {
    const j = await voiceFetchJson('/api/voice/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio_id: audioId }),
    }, 30000);
    const text = j && typeof j.text === 'string' ? j.text.trim() : '';
    if (j && j.ok === true && text) {
      return { ok: true, text, model: j.model || '', providerMs: j.provider_ms };
    }
    return {
      ok: false,
      error: (j && (j.error || j.message)) || 'empty_text',
      reason: (j && (j.reason || j.message)) || '服务端转写没有返回文本。',
    };
  } catch (e) {
    const isTimeout = e && (e.name === 'AbortError' || e.name === 'TimeoutError');
    return {
      ok: false,
      error: isTimeout ? 'client_timeout' : 'network',
      reason: isTimeout
        ? '服务端转写超过 30 秒没有返回。可重试，或直接用下方文字入口输入同一句话。'
        : `调用服务端转写失败：${(e && e.message) || String(e)}。可重试，或直接用下方文字入口。`,
    };
  }
}

/* 识别：Web Speech API（只认麦克风，故与播放同时进行）。返回 { promise, stopSoft, abort } */
function voiceStartAsr(durMs) {
  const out = { promise: null, stopSoft: () => {}, abort: () => {} };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    out.promise = Promise.resolve({
      ok: false,
      error: 'unsupported',
      reason: '当前浏览器不支持 Web Speech API（SpeechRecognition）：请改用 Chrome / Edge 打开本页，或直接用下方文字输入。',
    });
    return out;
  }
  let rec = null;
  out.promise = new Promise((resolve) => {
    let done = false;
    let finalText = '';
    let interim = '';
    let timer = 0;
    const pick = () => (finalText || interim || '').trim();
    const finish = (r) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { rec.stop(); } catch (_) {}
      resolve(r);
    };
    try {
      rec = new SR();
    } catch (e) {
      finish({ ok: false, error: 'init_failed', reason: '浏览器语音识别初始化失败：' + (e && e.message ? e.message : String(e)) + '。请改用下方文字输入。' });
      return;
    }
    rec.lang = 'zh-CN';            // 硬性要求：识别语言必须中文
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = false;

    rec.onresult = (ev) => {
      for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (!r || !r[0]) continue;
        if (r.isFinal) finalText += r[0].transcript;
        else interim = r[0].transcript;
      }
      const live = pick();
      if (live) {
        voiceSetSeg('asr', 'run', `已听到「${live}」…`);
        renderVoiceSegments();
      }
    };
    rec.onerror = (ev) => {
      const err = (ev && ev.error) || 'asr_error';
      finish({ ok: false, error: err, reason: VOICE_ASR_ERROR_TEXT[err] || `浏览器识别失败（${err}）。请点「重新识别这段录音」重试，或改用下方文字输入。` });
    };
    rec.onend = () => {
      const t = pick();
      if (t) finish({ ok: true, text: t });
      else finish({ ok: false, error: 'no-speech', reason: VOICE_ASR_ERROR_TEXT['no-speech'] });
    };
    // 超时兜底：录音时长 + 10 秒，最少 12 秒（识别服务偶尔很慢）
    const limit = Math.max(12000, (Number(durMs) || 0) + 10000);
    timer = setTimeout(() => {
      finish({
        ok: false,
        timeout: true,
        reason: `识别等待超过 ${Math.round(limit / 1000)} 秒仍未返回结果（浏览器识别服务没有响应）。`,
      });
    }, limit);
    // 播放结束 → 稍等一会儿再收尾，给最后一段识别结果留出返回时间
    out.stopSoft = () => setTimeout(() => { try { rec.stop(); } catch (_) {} }, 700);
    out.abort = () => finish({ ok: false, error: 'aborted', reason: '识别被中断。' });
    try {
      rec.start();
    } catch (e) {
      finish({ ok: false, error: 'start_failed', reason: '启动浏览器识别失败：' + (e && e.message ? e.message : String(e)) + '。请改用下方文字输入。' });
    }
  });
  return out;
}

/* 播报：speechSynthesis。文本长度决定兜底超时，避免 onerror 不触发时永久挂住 */
function voiceSpeak(text) {
  return new Promise((resolve) => {
    const t = String(text || '').trim();
    if (!t) { resolve({ ok: false, error: 'empty' }); return; }
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve({ ok: false, error: 'unsupported' });
      return;
    }
    let done = false;
    let timer = 0;
    let started = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      resolve(r);
    };
    /* 系统里一个语音都没装时，speechSynthesis 有的浏览器会静默什么都不做
     * （既不 onstart 也不 onerror），界面就会永远停在「正在播报…」。
     * 先看一眼语音列表：getVoices() 首次可能为空（异步加载），最多等 800ms。
     * 完全没有语音就直接如实报 no_voice，不装作已经播报。 */
    const speakNow = () => {
      try { window.speechSynthesis.cancel(); } catch (_) {}
      const u = new SpeechSynthesisUtterance(t);
      u.lang = 'zh-CN';
      u.rate = 1;
      u.pitch = 1;
      u.onstart = () => { started = true; };
      u.onend = () => finish(started ? { ok: true } : { ok: false, error: 'no_output' });
      u.onerror = (ev) => finish({ ok: false, error: (ev && ev.error) || 'speech_error' });
      timer = setTimeout(() => finish({ ok: false, error: started ? 'timeout' : 'no_output' }),
        Math.min(60000, 8000 + t.length * 260));
      try { window.speechSynthesis.speak(u); } catch (e) {
        finish({ ok: false, error: 'speak_failed' });
      }
    };
    let voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch (_) { voices = []; }
    if (voices.length) { speakNow(); return; }
    let waited = 0;
    const onVoices = () => {
      try { voices = window.speechSynthesis.getVoices() || []; } catch (_) { voices = []; }
      if (voices.length) {
        try { window.speechSynthesis.onvoiceschanged = null; } catch (_) {}
        speakNow();
      }
    };
    try { window.speechSynthesis.onvoiceschanged = onVoices; } catch (_) {}
    const tick = setInterval(() => {
      waited += 200;
      onVoices();
      if (done || voices.length || waited >= 800) {
        clearInterval(tick);
        try { window.speechSynthesis.onvoiceschanged = null; } catch (_) {}
        if (!done && !voices.length) finish({ ok: false, error: 'no_voice' });
      }
    }, 200);
  });
}

/* ③ 任务 + ④ 播报：两条识别路径（本机 Web Speech / 服务端转写）共用这同一段流程。
 *
 * 抽出来的理由：识别来源不同，但「交给 /api/nl」与「播报回复」必须完全一致，
 * 否则两条路径的失败语义会各自漂移，同一个问题在两个入口给出不同解释。
 * text 已由上层负责上报 transcribed 阶段。 */
async function voiceTaskAndSpeak(audioId, text) {
  const rid = VOICE.rid;
  /* 停止口令（第 6 周）：说「停止 / 取消 / 别播了」就等于点了停止按钮。
   * 这一步必须在执行任务之前判 —— 否则「停止」会被当成一条普通指令发给模型。 */
  if (VOICE_STOP_WORDS.test(String(text || '').trim())) {
    voiceSetSeg('task', 'wait', '识别到停止口令，未执行任务');
    voiceSetSeg('tts', 'wait', '未执行');
    renderVoiceSegments();
    await voiceCancel(`听到停止口令「${String(text).trim().slice(0, 12)}」`);
    return;
  }
  // ---- 任务：复用第 4 周 /api/nl（不另造判定规则）----
  voiceSetSeg('task', 'run', '正在交给 /api/nl…');
  renderVoiceSegments();
  voiceNote('识别成功，正在执行任务（采集类请求会等待设备真实结果，可能需要几秒）。');
  await voicePostState({ stage: 'task_running', audio_id: audioId });
  if (voiceStale(rid)) return;      // 上一条 POST 期间用户已经点了停止

  let nl = null;
  let nlErr = null;
  try {
    nl = await voiceFetchJson('/api/nl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, request_id: rid, session_id: voiceSessionId() }),
    }, 25000);
  } catch (e) { nlErr = e; }

  /* 迟到的旧结果：这条回复不属于当前链路（用户已重新录音 / 已取消）。
   * 直接丢掉，不进渲染、不播报 —— 课程判据「迟到结果不得重新播放或触发动作」。 */
  if (voiceStale(rid)) return;
  if (nl && nl.cancelled === true) {
    voiceSetSeg('task', 'fail', '结果已丢弃（这次链路已取消）');
    voiceSetSeg('tts', 'wait', '未播报');
    renderVoiceSegments();
    renderVoiceFailure('cancelled', nl.note || '这次链路已被取消，晚到的结果按规则丢弃。');
    voiceNote('这次链路已被取消，服务端把晚到的结果丢掉了（没有执行、也没有播报）。');
    return;
  }

  if (!nl || nl.ok === false) {
    const isTimeout = !!(nlErr && (nlErr.name === 'AbortError' || nlErr.name === 'TimeoutError'));
    const detail = nlErr
      ? (isTimeout ? '/api/nl 超过 25 秒没有返回' : `请求 /api/nl 失败：${nlErr.message || nlErr.name}`)
      : ((nl && (nl.message || nl.error)) || '服务端未返回结果');
    const reason = isTimeout
      ? `${detail}（采集类任务可能卡在设备侧）。可等设备恢复后重试，或直接用下方文字入口输入同一句话。`
      : `${detail}。请稍后点「重新识别这段录音」重试，或直接用下方文字入口输入同一句话。`;
    voiceSetSeg('task', 'fail', isTimeout ? '任务执行超时' : '任务请求失败');
    voiceSetSeg('tts', 'wait', '未执行');
    renderVoiceSegments();
    /* 服务端失败枚举里能描述「卡住 / 没做完」的只有 timeout 一档，故阶段如实上报 timeout；
     * 但页面横幅按真实原因分两种措辞，不能让用户看到「超时」却发现其实是被拒绝 / 报错。 */
    renderVoiceFailure(isTimeout ? 'timeout' : 'task_failed', reason);
    voiceNote(reason);
    await voicePostState({ stage: 'timeout', audio_id: audioId, reason });
    return;
  }

  const intent = nl.intent || '(未识别意图)';
  const reply = nl.reply || '(服务端没有给出回复)';
  VOICE.reply = reply;
  /* 澄清（第 6 周）：服务端反问「你要查数据还是重采一次」时，把候选与有效期写到页面上，
   * 用户下一句只说「第一个」即可 —— 否则他看不出该回什么。
   * 上下文按 session 隔离、30 秒过期，这些事实都来自服务端，页面不自己编。 */
  const clarify = nl.clarify && Array.isArray(nl.clarify.options) ? nl.clarify : null;
  if (clarify) {
    const opts = clarify.options.map((o) => `${o.idx}）${o.text}`).join('　');
    voiceSetSeg('task', 'done', `需要澄清：${opts}（${Math.round((clarify.ttl_ms || 0) / 1000)} 秒内回「第一个」即可）`);
    renderVoiceSegments();
    voiceNote(`这句话有歧义。${opts}——直接说或输入「第一个」/「第二个」就能接上，有效期 ${Math.round((clarify.ttl_ms || 0) / 1000)} 秒。`);
  } else {
    voiceSetSeg('task', 'done', `intent=${intent} · ${reply}`);
    renderVoiceSegments();
  }
  const base = VOICE.tArrive || VOICE.t0;
  const toTaskDone = base ? Math.max(0, Date.now() - base) : null;
  await voicePostState({
    stage: 'task_done', audio_id: audioId, intent, reply,
    timings: {
      to_first_feedback_ms: VOICE.firstFeedbackMs != null ? VOICE.firstFeedbackMs : null,
      to_task_done_ms: toTaskDone,
    },
  });
  if (voiceStale(rid)) return;
  if (clarify) return;      // 澄清不是终点：不播报长串候选，等用户下一句

  // ---- 播报：speechSynthesis ----
  voiceSetSeg('tts', 'run', '正在播报…');
  renderVoiceSegments();
  voiceNote('任务完成，正在播报回复。');
  const spoken = await voiceSpeak(reply);
  if (spoken.ok) {
    voiceSetSeg('tts', 'done', '已在本机浏览器播报');
    renderVoiceSegments();
    await voicePostState({ stage: 'spoken', audio_id: audioId });
    voiceNote('链路完成：板端录音 → 识别 → /api/nl 任务 → 浏览器播报。');
    return;
  }
  /* 播报失败也要说清是哪一种「没播出来」：本机没装中文语音 / 没有输出设备 /
   * 浏览器拒绝自动播放。绝不写成「已播报」——文字回复本来就已经显示在页面上了，
   * 谎报一次发声只会让人以为设备正常。 */
  const why = spoken.error;
  const human = why === 'no_voice'
    ? '本机没有可用的语音合成声音（系统未安装中文语音），未实际发声'
    : why === 'no_output'
      ? '本机的语音合成没有真正发声（可能没有可用的扬声器/输出设备）'
      : `浏览器没能播报（${why}）`;
  voiceSetSeg('tts', 'fail', human);
  renderVoiceSegments();
  voiceNote(`回复已显示在页面上，但${human}。可点「再播报一次」重试，或直接看页面上的文字回复。`);
}

/* 主链路：接管一段新录音，依次走完 播放+识别 → /api/nl → 播报，每步推进服务端状态 */
async function voiceStartChain(audioId) {
  if (VOICE.busy || !audioId) return;
  VOICE.busy = true;
  /* 一次按键 = 一条新链路 = 一个新 request_id。旧链路的任何晚到结果都因为
   * rid 不匹配而被丢弃（下面每个 await 之后都有 voiceStale 判定）。 */
  VOICE.cancelled = false;
  VOICE.cancelReason = '';
  VOICE.rid = voiceNewRequestId();
  VOICE.t0 = Date.now();
  /* 时序基线：服务端收到这段录音的时刻（到站）。取不到才退回链路起点 t0。
   * 这两项必须共用一个基线，否则「首次反馈」与「任务完成」不能相减解释。 */
  VOICE.tArrive = (VOICE.state && VOICE.state.audio_id === audioId
    && Number(VOICE.state.received_at) > 0) ? Number(VOICE.state.received_at) : VOICE.t0;
  VOICE.firstFeedbackMs = null;
  const rid = VOICE.rid;
  VOICE.lastAudioId = audioId;
  voiceSegReset();
  voiceSetSeg('record', 'run', '正在从服务端读取这段 WAV…');
  renderVoiceSegments();
  renderVoiceFailure(null);
  voiceNote('已发现新录音，正在自动走链路：播放 → 识别 → 任务 → 播报。');
  /* 首次反馈：页面已经动了的那一刻，减去录音到站的时刻。
   * 用 t0 会恒得 0（同一毫秒），那是个没有信息量的数字 —— 2026-11-18 真机就是这样。 */
  if (VOICE.firstFeedbackMs == null) {
    VOICE.firstFeedbackMs = Math.max(0, Date.now() - (VOICE.tArrive || VOICE.t0));
  }

  try {
    // ---- ① 录音：取服务端实测元信息（时长 / 字节 / 电平，静音判定的事实来源）----
    let latest = null;
    try {
      const j = await voiceFetchJson('/api/voice', null, 6000);
      if (j && j.latest && j.latest.audio_id === audioId) latest = j.latest;
    } catch (_) { /* 取不到元信息也不阻断，后面用状态快照里的值 */ }
    const sv = VOICE.state || {};
    const durMs = (latest && latest.duration_ms != null) ? latest.duration_ms : sv.duration_ms;
    const bytes = (latest && latest.bytes != null) ? latest.bytes : sv.bytes;
    renderVoiceFacts({ duration_ms: durMs, bytes });
    voiceSetSeg('record', 'done', `${voiceDurLabel(durMs)} · ${voiceBytesLabel(bytes)} · 板载麦克风`);
    renderVoiceSegments();

    // ---- ② 无声 / 过短：先判掉，别让识别白跑一趟 ----
    const tooShort = durMs != null && Number(durMs) > 0 && Number(durMs) < 300;
    const silentHint = !!(latest && latest.silent_hint === true);
    const nearlyEmpty = bytes != null && Number(bytes) < 200;
    if (silentHint || tooShort || nearlyEmpty) {
      const peak = latest && latest.peak_dbfs != null ? `服务端实测峰值 ${latest.peak_dbfs} dBFS（低于 -40 dBFS 判为无声）` : '服务端判定这段 WAV 基本无声';
      const reason = '没有检测到语音：' + peak
        + (tooShort ? `；录音仅 ${voiceDurLabel(durMs)}，太短` : '')
        + (nearlyEmpty ? `；文件只有 ${voiceBytesLabel(bytes)}` : '')
        + '。';
      voiceSetSeg('record', 'fail', '没有检测到语音');
      voiceSetSeg('asr', 'wait', '未进入识别（这段录音没有语音）');
      voiceSetSeg('task', 'wait', '未执行');
      voiceSetSeg('tts', 'wait', '未执行');
      renderVoiceSegments();
      renderVoiceFailure('silent', reason);
      voiceNote('这段录音没有可识别的语音：' + peak + '。请靠近板载麦克风重录，或使用下方文字入口。');
      await voicePostState({ stage: 'silent', audio_id: audioId, reason });
      return;
    }

    // ---- ②b 麦克风自检：本机没有录音设备时，先说清「缺设备」而不是「去允许权限」----
    /* 2026-10-30 实测：本机 12 个录音端点全为 NOTPRESENT/UNPLUGGED，
     * 但 Web Speech API 只报 not-allowed，页面于是把人引向「去地址栏允许权限」——
     * 一个永远解决不了的方向。所以先主动看一眼设备列表，缺设备就直接给准确原因。 */
    const mic = await voiceProbeMic();
    if (voiceStale(rid)) return;
    if (!mic.ok) {
      /* 没有本机麦克风 → 改走服务端转写。
       * Web Speech API 只能听麦克风；缺设备时「扬声器外放→麦克风听回」物理上不成立，
       * 所以这里不再报错退出，而是把 WAV 直接交给服务端的识别接口（GLM-ASR）。 */
      const sv0 = VOICE.state || {};
      const asrCfg = sv0.asr || {};
      /* 服务端转写默认是关闭的（启用意味着把录音发给厂商，必须由人显式开启）。
       * 关闭时不要试、也不要说「失败了」，直接说清现状与两条出路。 */
      if (asrCfg.enabled === false && !asrCfg.local_available) {
        const reason = '本机没有可用的麦克风，而服务端转写当前处于关闭状态（默认关闭：'
          + '启用会把这段录音发送到识别服务厂商）。要启用它，在 config.local.json 里加 "asrEnabled": true 并重启服务；'
          + '在此之前请直接用下方「文字入口」输入同一句话，任务照样能完成。';
        voiceSetSeg('asr', 'fail', '未识别（无麦克风，服务端转写未启用）');
        voiceSetSeg('task', 'wait', '未执行');
        voiceSetSeg('tts', 'wait', '未执行');
        renderVoiceSegments();
        renderVoiceFailure('asr_failed', reason);
        voiceNote(reason);
        await voicePostState({ stage: 'asr_failed', audio_id: audioId, reason });
        return;
      }
      els.voicePlayer.src = `/api/voice/audio/${encodeURIComponent(audioId)}`;
      try { els.voicePlayer.currentTime = 0; } catch (_) {}
      voiceSetSeg('asr', 'run', `本机没有录音设备，改用${asrCfg.local_available ? voiceLocalEngineLabel(asrCfg) + '（录音不上传）' : '服务端转写（' + (asrCfg.model || 'GLM-ASR') + '）'}…`);
      renderVoiceSegments();
      voiceNote(asrCfg.local_available
        ? '本机没有可用的麦克风，浏览器识别收不到声音，已自动改用' + voiceLocalEngineLabel(asrCfg) + '：WAV 直接在本机转成文字，不联网、不上传。'
        : '本机没有可用的麦克风，浏览器识别收不到声音，已自动改用服务端转写：把这段 WAV 直接交给识别接口，不需要本机声卡。');
      const tr = await voiceTranscribeServer(audioId);
      if (voiceStale(rid)) return;
      if (!tr.ok) {
        const reason = tr.reason;
        voiceSetSeg('asr', 'fail', '服务端转写未成功');
        voiceSetSeg('task', 'wait', '未执行');
        voiceSetSeg('tts', 'wait', '未执行');
        renderVoiceSegments();
        renderVoiceFailure('asr_failed', reason);
        voiceNote(reason);
        await voicePostState({ stage: 'asr_failed', audio_id: audioId, reason });
        return;
      }
      voiceSetSeg('asr', 'done', `识别文本（${asrCfg.local_available ? '本机离线识别' : '服务端转写'}）：「${tr.text}」`);
      renderVoiceSegments();
      await voicePostState({ stage: 'transcribed', audio_id: audioId, transcript: tr.text, asr_engine: tr.engine || null });
      await voiceTaskAndSpeak(audioId, tr.text);
      return;
    }

    // ---- ③ 播放 + 识别（同时进行：识别只能听麦克风，靠外放让它听到这段录音）----
    els.voicePlayer.src = `/api/voice/audio/${encodeURIComponent(audioId)}`;
    try { els.voicePlayer.currentTime = 0; } catch (_) {}
    voiceSetSeg('asr', 'run', '浏览器正在听这段录音（zh-CN）…');
    renderVoiceSegments();
    voiceNote('正在播放并识别：请保持扬声器可听见、音量适中，识别期间不要说话。');

    const asr = voiceStartAsr(durMs);
    VOICE.asrObj = asr;
    let played = true;
    let playErr = '';
    try {
      await els.voicePlayer.play();
    } catch (e) {
      played = false;
      playErr = (e && e.message) ? e.message : '浏览器拒绝了自动播放';
    }
    if (!played) {
      // 自动播放被拦不是「识别失败」，是「录音没放出来」：单独说清楚，不冒充识别结果
      asr.abort();
      const reason = `浏览器阻止了自动播放，这段录音没能放出来，麦克风也就听不到它（${playErr}）。请点页面上的播放按钮后再点「重新识别这段录音」，或改用文字输入。`;
      voiceSetSeg('asr', 'fail', '未识别（录音未能播放）');
      voiceSetSeg('task', 'wait', '未执行');
      voiceSetSeg('tts', 'wait', '未执行');
      renderVoiceSegments();
      // 服务端只失败分支有枚举：这里用 asr_failed（识别这一步没完成），原因如实写明是自动播放被拦
      renderVoiceFailure('asr_failed', reason);
      voiceNote('自动播放被浏览器拦截。点播放按钮听过这段录音后，再点「重新识别这段录音」；也可以直接用文字入口。');
      await voicePostState({ stage: 'asr_failed', audio_id: audioId, reason });
      return;
    }
    const onEnded = () => asr.stopSoft();
    els.voicePlayer.addEventListener('ended', onEnded, { once: true });

    const speech = await asr.promise;
    VOICE.asrObj = null;
    if (voiceStale(rid)) return;
    if (!speech.ok) {
      if (speech.timeout) {
        const reason = `识别超时：${speech.reason || ''} 可点「重新识别这段录音」重试；如果一直超时，请直接用下方文字入口输入任务。`;
        voiceSetSeg('asr', 'fail', '识别超时');
        voiceSetSeg('task', 'wait', '未执行');
        voiceSetSeg('tts', 'wait', '未执行');
        renderVoiceSegments();
        renderVoiceFailure('timeout', reason);
        voiceNote('识别超时。检查网络（Web Speech API 依赖浏览器厂商的识别服务）后重试，或改用文字入口。');
        await voicePostState({ stage: 'timeout', audio_id: audioId, reason });
        return;
      }
      const reason = speech.reason || `浏览器识别失败（${speech.error || '未知原因'}）。请重试或改用文字输入。`;
      voiceSetSeg('asr', 'fail', speech.error === 'unsupported' ? '浏览器不支持 Web Speech API' : '识别失败');
      voiceSetSeg('task', 'wait', '未执行');
      voiceSetSeg('tts', 'wait', '未执行');
      renderVoiceSegments();
      renderVoiceFailure('asr_failed', reason);
      voiceNote(reason);
      await voicePostState({ stage: 'asr_failed', audio_id: audioId, reason });
      return;
    }

    const text = String(speech.text || '').trim();
    voiceSetSeg('asr', 'done', `识别文本（Web Speech）：「${text}」`);
    renderVoiceSegments();
    await voicePostState({ stage: 'transcribed', audio_id: audioId, transcript: text, asr_engine: 'browser_speech' });
    visionAskByVoice(text);
    await voiceTaskAndSpeak(audioId, text);
  } catch (e) {
    voiceNote('链路异常：' + ((e && e.message) || String(e)) + '。可使用下方文字入口完成任务。');
    renderVoiceSegments();
  } finally {
    VOICE.busy = false;
    voicePoll();   // 收尾后与服务端对齐一次（服务端是唯一真源）
  }
}

/* 按钮：文字入口只发 /api/nl，不伪造语音状态（它本来就没有音频） */
if (els.voiceTextForm) {
  els.voiceTextForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const text = (els.voiceTextInput.value || '').trim();
    if (!text) return;
    els.voiceTextInput.value = '';
    // 第 9 周：若存在待应答的主动询问，且这句是「重拍 / 不用」，直接应答询问，不当作新任务
    const askAct = await visionAskByVoice(text);
    if (askAct && askAct.acted) {
      els.voiceTextSend.disabled = false;
      const decided = askAct.ask && askAct.ask.state === 'confirmed' ? '重拍' : '不用（已进入冷却）';
      els.voiceTextResult.innerHTML = `已应答主动询问：<b>${escHtml(text)}</b> → ${escHtml(decided)}`;
      return;
    }
    els.voiceTextSend.disabled = true;
    els.voiceTextResult.innerHTML = `正在执行「${escHtml(text)}」…`;
    try {
      const j = await voiceFetchJson('/api/nl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      }, 30000);
      if (!j || j.ok === false) throw new Error((j && (j.error || j.message)) || '服务端未返回结果');
      const intent = j.intent || '(未识别意图)';
      const reply = j.reply || '(服务端没有给出回复)';
      els.voiceTextResult.innerHTML =
        `已执行：<b>${escHtml(text)}</b><br>` +
        `intent：<code>${escHtml(intent)}</code> · 引擎：${escHtml(j.engine || '—')} · 文案：${j.reply_by === 'llm' ? 'LLM' : '模板'}<br>` +
        `回复：${escHtml(reply)}`;
      els.voiceTextTag.textContent = '刚刚执行成功';
      els.voiceTextTag.className = 'tag tag-ok';
      const sp = await voiceSpeak(reply);
      els.voiceTextResult.innerHTML += sp.ok
        ? '<br><span class="obs-check ok">✓ 已用浏览器播报这条回复</span>'
        : `<br><span class="obs-check no">浏览器未能播报（${escHtml(String(sp.error))}）</span>`;
    } catch (e) {
      const msg = (e && e.name === 'AbortError')
        ? '服务端超过 30 秒没有返回（可能卡在采集任务上）'
        : ((e && e.message) || '未知错误');
      els.voiceTextResult.innerHTML = `文字入口执行失败：${escHtml(msg)}。语音链路不受影响。`;
      els.voiceTextTag.textContent = '请求失败';
      els.voiceTextTag.className = 'tag tag-warn';
    } finally {
      els.voiceTextSend.disabled = false;
    }
  });
}

/* 停止按钮（第 6 周）：点一下立刻停 —— 不要求「正在录音」才生效，
 * 因为真正需要停的往往是「识别/任务/播报正在跑」的时候。 */
if (els.btnVoiceStop) {
  els.btnVoiceStop.onclick = () => {
    if (VOICE.cancelled) { voiceNote('这次链路已经停过了。要重新来一遍：长按 PLAY 键 2 秒重新录音，或用下方文字入口。'); return; }
    if (!VOICE.busy && !(VOICE.state && ['recorded','transcribed','task_running'].includes(VOICE.state.stage))) {
      voiceNote('当前没有在跑的链路，不需要停。');
      return;
    }
    voiceCancel('点了页面上的停止');
  };
}

/* 回到待机（第 6 周）：取消是终点，但页面不能一直停在「已停止」——
 * 用户还要能马上重来一次。这个动作不动服务端阶段。 */
if (els.btnVoiceIdle) {
  els.btnVoiceIdle.onclick = () => voiceToIdle();
}
if (els.btnVoiceRetry) {
  els.btnVoiceRetry.onclick = () => {
    const sv = VOICE.state || {};
    if (VOICE.busy) { voiceNote('链路正在运行，请等这一步结束再重试。'); return; }
    if (!sv.audio_id || !sv.has_audio) { voiceNote('还没有可重试的录音：先在开发板上按键录一段。'); return; }
    voiceStartChain(sv.audio_id);
  };
}

if (els.btnVoiceSpeak) {
  els.btnVoiceSpeak.onclick = async () => {
    const reply = (VOICE.state && VOICE.state.reply) || VOICE.reply || '';
    if (!reply) { voiceNote('还没有可播报的回复：等任务执行完成，或先用文字入口执行一次。'); return; }
    voiceSetSeg('tts', 'run', '正在播报…');
    renderVoiceSegments();
    const sp = await voiceSpeak(reply);
    if (sp.ok) {
      voiceSetSeg('tts', 'done', '已在本机浏览器播报');
      renderVoiceSegments();
      if (VOICE.state && VOICE.state.audio_id) await voicePostState({ stage: 'spoken', audio_id: VOICE.state.audio_id });
    } else {
      voiceSetSeg('tts', 'fail', `播报失败（${sp.error}）`);
      renderVoiceSegments();
      voiceNote('播报失败（' + sp.error + '）：请确认系统有可用的语音合成引擎或已选中中文语音。');
    }
  };
}

if (els.vxCopy) {
  els.vxCopy.onclick = async () => {
    const sv = VOICE.state || {};
    const txt = (sv.transcript || '').trim();
    if (!txt) { voiceNote('还没有识别出的文字可复制。'); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(txt);
      else {
        const ta = document.createElement('textarea');
        ta.value = txt; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      }
      els.vxCopy.textContent = '已复制';
      setTimeout(() => { els.vxCopy.textContent = '复制文字'; }, 1500);
    } catch (e) {
      voiceNote('复制失败，请手动选中文字复制：' + (e && e.message ? e.message : e));
    }
  };
}

if (els.btnVoiceUseText) {
  els.btnVoiceUseText.onclick = () => {
    if (els.voiceTextInput) {
      els.voiceTextInput.focus();
      els.voiceTextInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };
}

// ---------------------------------------------------------------- 分页路由
// 单页应用 + hash 路由：地址栏 #live / #collect / #records，刷新不丢页面。
const PAGES = ['live', 'collect', 'help', 'cam', 'sources', 'context', 'prefs', 'caps', 'sync', 'records', 'ask', 'voice'];
function showPage(name) {
  if (!PAGES.includes(name)) name = 'live';
  S.page = name;
  document.querySelectorAll('.page').forEach((el) => el.classList.toggle('on', el.dataset.page === name));
  document.querySelectorAll('.pagetab').forEach((el) => el.classList.toggle('on', el.dataset.page === name));

  // 离开摄像头页时主动断开 MJPEG。
  // 否则 <img src="/api/cam.mjpg"> 会一直保持连接，浏览器在后台以推流帧率
  // 持续解码（板端也在白推流），占用主线程 —— 在实时监控页上就表现为卡顿。
  // 回到摄像头页时 loadCam() → renderCam() 会重新挂上 src，自动恢复画面。
  if (name !== 'cam' && els.camView && els.camView.getAttribute('src')) {
    els.camView.removeAttribute('src');
  }

  needDraw = true;   // 回到实时页时立即重画（隐藏期间画布尺寸为 0）
  invalidateCanvasRects();   // 页面切换会改变画布可见尺寸，缓存的 rect 需重测
  if (name === 'cam') loadCam();   // 进入摄像头页立即刷新一次状态
  if (name === 'sources') loadSources();   // 进入多源页立即刷新
  if (name === 'context') loadContext();   // 进入上下文页立即刷新
  if (name === 'prefs') loadPrefs();        // 进入偏好页立即刷新
  if (name === 'caps') loadCaps();          // 进入能力页立即刷新
  if (name === 'sync') loadSync();           // 进入同步页立即刷新
  if (name === 'ask') loadNlCap(); // 进入自然语言页刷新能力说明（引擎/白名单）
  if (name === 'voice') voicePoll();   // 进入语音页立即同步一次全链状态
}
window.addEventListener('hashchange', () => showPage(location.hash.slice(1)));
showPage(location.hash.slice(1) || 'live');

// ---------------------------------------------------------------- 原始日志
/* 原始日志。
 *
 * 性能要点：每收到一帧就会有一条原始日志。若每次直接 appendChild 并给
 * scrollTop 赋值，浏览器必须为每次赋值做一次同步布局（forced reflow）——
 * 10Hz 下就是每秒十几次整页重排，这是实时页卡顿的第二个来源。
 * 改为：先入队，用 requestAnimationFrame 合并成一次批量写入（DocumentFragment），
 * 并且只在用户本来就贴着底部时才自动滚动（否则会打断向上翻阅历史）。 */
let rawPending = [];
let rawRaf = 0;
const RAW_DOM_MAX = 300;

function flushRaw() {
  rawRaf = 0;
  if (!rawPending.length) return;
  const el = els.rawLog;
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  const frag = document.createDocumentFragment();
  for (const it of rawPending) {
    const div = document.createElement('div');
    div.className = 'line' + (it.ok ? ' ok' : ' err');
    div.innerHTML = `<span class="ts">${fmtTime(it.ts)}</span>${escHtml(it.text)}`;
    frag.appendChild(div);
  }
  rawPending = [];
  el.appendChild(frag);
  while (el.childElementCount > RAW_DOM_MAX) el.removeChild(el.firstChild);
  if (nearBottom) el.scrollTop = el.scrollHeight;
}

function appendRaw(ts, text, ok) {
  rawPending.push({ ts, text, ok });
  if (!rawRaf) rawRaf = requestAnimationFrame(flushRaw);
}
els.btnClearLog.onclick = () => { rawPending = []; els.rawLog.innerHTML = ''; };

// ---------------------------------------------------------------- 端口
async function loadPorts() {
  try {
    const d = await (await fetch('/api/ports')).json();
    const cur = els.portSelect.value;
    const list = d.ports || [];
    els.portSelect.innerHTML =
      '<option value="">自动识别…</option>' +
      list.map((p) => {
        const tag = p.score >= 100 ? ' ★ESP32' : p.score > 0 ? ' ·USB' : '';
        return `<option value="${escHtml(p.path)}">${escHtml(p.path)}${p.manufacturer ? ' — ' + escHtml(p.manufacturer) : ''}${tag}</option>`;
      }).join('');
    if (cur && list.some((p) => p.path === cur)) els.portSelect.value = cur;
  } catch (_) { /* 忽略 */ }
}
els.btnRefresh.onclick = loadPorts;

els.btnConnect.onclick = async () => {
  els.btnConnect.disabled = true;
  const old = els.btnConnect.textContent;
  els.btnConnect.textContent = '连接中…';
  try {
    await fetch('/api/connect', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        portPath: els.portSelect.value || null,
        baudRate: Number(els.baudSelect.value),
        autoDetect: !els.portSelect.value,
      }),
    });
  } finally {
    els.btnConnect.disabled = false;
    els.btnConnect.textContent = old;
  }
};

els.btnDisconnect.onclick = () => fetch('/api/disconnect', { method: 'POST' });
els.chkAuto.onchange = () => fetch('/api/config', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ autoReconnect: els.chkAuto.checked }),
});
els.chartUnit.onchange = () => { needDraw = true; };
els.chartRange.onchange = () => { needDraw = true; };
// 去直流开关：三轴叠到同一水平线，便于对比波形（默认开）
els.btnChartAC.classList.toggle('on', CHART_AC);
els.btnChartAC.textContent = CHART_AC ? '去直流 · 开' : '去直流';
els.btnChartAC.onclick = () => {
  CHART_AC = !CHART_AC;
  els.btnChartAC.classList.toggle('on', CHART_AC);
  els.btnChartAC.textContent = CHART_AC ? '去直流 · 开' : '去直流';
  needDraw = true;
};
// 波形暂停/继续
els.btnChartPause.onclick = () => {
  CHART_PAUSED = !CHART_PAUSED;
  els.btnChartPause.classList.toggle('on', CHART_PAUSED);
  els.btnChartPause.textContent = CHART_PAUSED ? '继续' : '暂停';
  needDraw = true;
};

// 平滑播放（抗抖动缓冲）：整幅曲线延后约 2s 绘制，吸收设备偶发上报空档
function applySmoothUI() {
  const on = CHART_DELAY_MS > 0;
  els.btnChartSmooth.classList.toggle('on', on);
  els.btnChartSmooth.textContent = on ? '平滑播放 · 开' : '平滑播放';
  els.btnChartSmooth.title = on
    ? '平滑播放已开启：曲线整体延后约 2 秒绘制（右端刻度显示 -2s，不是"现在"）。用于吸收设备偶发上报空档，画面更匀速。'
    : '平滑播放：把曲线整体延后约 2 秒绘制，用于吸收设备上报的偶发空档（设备每帧同步上传，偶发重试会造成 1~4 秒间隔，表现为曲线走走停停）。开启后画面更匀速，代价是曲线比真实时刻晚约 2 秒，右端刻度会从「现在」变为「-2s」如实标注。';
  needDraw = true;
}
try { if (localStorage.getItem(CHART_DELAY_KEY) === '1') CHART_DELAY_MS = CHART_DELAY_MAX_MS; } catch (_) {}
applySmoothUI();
els.btnChartSmooth.onclick = () => {
  CHART_DELAY_MS = CHART_DELAY_MS > 0 ? 0 : CHART_DELAY_MAX_MS;
  try { localStorage.setItem(CHART_DELAY_KEY, CHART_DELAY_MS > 0 ? '1' : '0'); } catch (_) {}
  applySmoothUI();
};

// 水平归零：把当前 X/Y 记为水平基准；再点一次清除
els.btnLevelZero.onclick = () => {
  if (LEVEL_ZERO) { setLevelZero(null); return; }
  if (Number.isFinite(S.lastAx) && Number.isFinite(S.lastAy)) {
    setLevelZero({ x: S.lastAx, y: S.lastAy });
  } else if (els.levelCap) {
    els.levelCap.textContent = '尚未收到三轴数据，无法归零';
  }
};
updateLevelCap();

// ---------------------------------------------------------------- 诊断
els.btnDiag.onclick = async () => {
  els.diagOut.classList.remove('hidden');
  els.diagOut.textContent = '诊断中…';
  try {
    const d = await (await fetch('/api/diag')).json();
    const ports = (d.ports || []).map((p) =>
      p.error ? `    ${p.error}` : `    ${p.path}  ${p.manufacturer || ''}  vid=${p.vendorId || '-'}  score=${p.score}`
    ).join('\n') || '    （无）';
    els.diagOut.textContent = [
      `运行环境     ${d.runtime.node} / ${d.runtime.platform} / serialport ${d.serialportVersion}`,
      `当前串口     ${d.currentPort || '（未连接）'}   已打开=${d.portOpen ? '是' : '否'}   波特率=${d.baudRate}`,
      `已接收字节   ${d.bytesReceived}`,
      `报文统计     共 ${d.lines.total} 行 / 有效 ${d.lines.valid} / 无效 ${d.lines.invalid}`,
      d.lastOpenError ? `打开失败原因 ${d.lastOpenError}` : '',
      d.lastError ? `最近错误     ${d.lastError}` : '',
      '',
      '可用串口：',
      ports,
      '',
      '排查建议：',
      ...(d.hints && d.hints.length ? d.hints.map((h) => '    · ' + h) : ['    · 未发现明显问题']),
    ].filter((x) => x !== undefined && x !== '').join('\n');
  } catch (e) {
    els.diagOut.textContent = '诊断失败：' + e.message;
  }
};

// ---------------------------------------------------------------- 波特率探测
els.btnProbe.onclick = async () => {
  const portPath = els.portSelect.value || (S.device && S.device.path) || null;
  els.diagOut.classList.remove('hidden');
  if (!portPath) { els.diagOut.textContent = '请先选择一个串口（或让平台自动识别到设备）。'; return; }
  els.btnProbe.disabled = true;
  const old = els.btnProbe.textContent;
  els.btnProbe.textContent = '探测中…';
  try {
    const r = await (await fetch('/api/probe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portPath, ms: 1500 }),
    })).json();
    if (r.error) { els.diagOut.textContent = '探测失败：' + r.error; return; }
    const rows = r.results.map((x) => {
      const tail = x.error ? `打开失败: ${x.error}`
        : x.bytes > 0 ? `收到 ${x.bytes} 字节  ${(x.sample[0] || '').slice(0, 60)}`
        : '无数据';
      return `    ${String(x.baudRate).padStart(7)}  ${tail}`;
    }).join('\n');
    els.diagOut.textContent = [
      `串口 ${r.port} 波特率探测（每个波特率监听 ${r.ms}ms）：`,
      '',
      rows,
      '',
      r.nativeUsb
        ? '这是 Espressif 原生 USB 串口（VID 303A），波特率对它没有意义。各档「无数据」= 开发板当前没往该口发送内容。'
        : (r.suggestedBaudRate
          ? `建议波特率：${r.suggestedBaudRate} —— 已探测到数据。`
          : '所有波特率均无任何数据输出：可能未烧录程序、或程序未向串口输出。'),
    ].join('\n');
    if (r.suggestedBaudRate) els.baudSelect.value = String(r.suggestedBaudRate);
  } catch (e) {
    els.diagOut.textContent = '探测失败：' + e.message;
  } finally {
    els.btnProbe.disabled = false;
    els.btnProbe.textContent = old;
  }
};

// ---------------------------------------------------------------- 录制
els.btnRecord.onclick = async () => {
  if (!recording) {
    await fetch('/api/record', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start' }),
    });
    recording = true;
    els.btnRecord.textContent = '停止并下载';
    els.btnRecord.classList.add('btn-primary');
    return;
  }
  const r = await (await fetch('/api/record', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'stop' }),
  })).json();
  recording = false;
  els.btnRecord.textContent = '开始记录';
  els.btnRecord.classList.remove('btn-primary');
  if (r.rows > 0 && r.file) {
    const a = document.createElement('a');
    a.href = `/api/record/download?file=${encodeURIComponent(r.file)}`;
    a.download = r.file;
    document.body.appendChild(a); a.click(); a.remove();
    els.chartHint.textContent = `已保存 ${r.rows} 条真实采样：${r.file}`;
  } else {
    els.chartHint.textContent = '录制期间没有收到任何设备数据，未生成文件。';
  }
};

// ---------------------------------------------------------------- 原始记录查询
async function loadDevices() {
  try {
    const d = await (await fetch('/api/devices')).json();
    const cur = els.deviceSelect.value;
    const list = (d.devices || []).filter((x) => x.count > 0);
    els.deviceSelect.innerHTML =
      '<option value="">本组设备</option>' +
      list.map((x) => `<option value="${escHtml(x.device_id)}">${escHtml(x.device_id)}（${x.count}）</option>`).join('');
    if (cur) els.deviceSelect.value = cur;
  } catch (_) { /* 忽略 */ }
}

async function queryRecords() {
  const dev = els.deviceSelect.value;
  const limit = Number(els.limitSelect.value) || 50;
  els.btnQuery.disabled = true;
  els.btnQuery.textContent = '查询中…';
  els.recordsTable.innerHTML = '<div class="empty">查询中…</div>';
  try {
    const url = `/api/records?limit=${limit}` + (dev ? `&device=${encodeURIComponent(dev)}` : '');
    const d = await (await fetch(url)).json();
    const rows = d.rows || [];
    if (!rows.length) {
      els.recordsTable.innerHTML = '<div class="empty">暂无真实记录（先让板端上报，或确认 WiFi 已推送到此服务）。</div>';
    } else {
      const keys = new Set();
      for (const r of rows) for (const k of Object.keys(r.fields || {})) keys.add(k);
      const fk = Array.from(keys).slice(0, 8);
      const head = `<tr><th>#</th><th>服务端接收时间</th><th>板端时间</th><th>偏差ms</th>${fk.map((k) => `<th>${escHtml(k)}</th>`).join('')}</tr>`;
      const body = rows.map((r) => {
        const f = r.fields || {};
        const skCls = r.skew_ms == null ? '' : (Math.abs(r.skew_ms) < 2000 ? 'ok' : 'warn');
        return `<tr><td>${r.seq}</td><td class="mono">${escHtml(r.recv_iso || '')}</td><td class="mono">${escHtml(r.board_iso || '—')}</td>` +
          `<td class="${skCls}">${r.skew_ms == null ? '—' : r.skew_ms}</td>` +
          fk.map((k) => `<td class="mono">${f[k] != null ? escHtml(String(f[k])) : ''}</td>`).join('') + '</tr>';
      }).join('');
      els.recordsTable.innerHTML = `<table class="rtable"><thead>${head}</thead><tbody>${body}</tbody></table>`;
    }
    els.btnCsv.href = `/api/records.csv?limit=${limit}` + (dev ? `&device=${encodeURIComponent(dev)}` : '');
  } catch (e) {
    els.recordsTable.innerHTML = '<div class="empty">查询失败：' + escHtml(e.message) + '</div>';
  } finally {
    els.btnQuery.disabled = false;
    els.btnQuery.textContent = '查询';
  }
}

els.btnQuery.onclick = queryRecords;
els.deviceSelect.onchange = queryRecords;
els.limitSelect.onchange = queryRecords;
loadDevices();
setInterval(loadDevices, 10000);

// ---------------------------------------------------------------- WebSocket
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);

  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }

    if (m.type === 'hello') {
      S.meta = Object.assign(S.meta, m.meta || {});
      clearAllData();
      S.connected = !!m.connected; S.live = !!m.live; S.transport = m.transport || null;
      S.portOpen = !!m.portOpen;
      S.wifiDownlink = !!m.wifiDownlink;
      S.downlinkKind = m.downlinkKind || null;
      S.device = m.device || null; S.deviceId = m.deviceId || null; S.deviceMac = m.deviceMac || null;
      S.deviceVerified = m.deviceVerified ?? null; S.expectedDeviceId = m.expectedDeviceId || null;
      S.lastDataAt = m.lastDataAt || null; S.boardTs = m.boardTs || null;
      S.boardIso = m.boardIso || null; S.seq = m.seq ?? null;
      if (m.config) {
        els.chkAuto.checked = !!m.config.autoReconnect;
        els.baudSelect.value = String(m.config.baudRate || 115200);
      }
      (m.raw || []).forEach((r) => appendRaw(r.ts, r.text, r.ok));
      if (m.fields && Object.keys(m.fields).length) { captureLink(m.fields); renderSample(m.fields, m.lastDataAt); }
      // 远程采集：恢复请求列表 / 模拟模式标记
      COLLECT.mockDevice = !!m.mockDevice;
      COLLECT.timeoutMs = m.collectTimeoutMs || 8000;
      COLLECT.reportPaused = !!m.reportPaused;
      if (m.requests && m.requests.length) renderCollect(m.requests[0]);
      renderCollectMode();
      // 教学求助：刷新页面后恢复当前状态
      HELP.channelReady = !!(m.help && m.help.channelReady);
      if (m.help) renderHelp(m.help);
      // 语音链路：刷新页面不丢四段状态（服务端 hello 里带快照）
      if (m.voice) voiceApplySnapshot(m.voice, true);
      renderStatus();
      return;
    }

    if (m.type === 'status') {
      S.connected = !!m.connected; S.live = !!m.live; S.transport = m.transport || S.transport;
      S.portOpen = m.portOpen !== undefined ? !!m.portOpen : S.portOpen;
      S.wifiDownlink = m.wifiDownlink !== undefined ? !!m.wifiDownlink : S.wifiDownlink;
      S.downlinkKind = m.downlinkKind !== undefined ? m.downlinkKind : S.downlinkKind;
      S.device = m.device !== undefined ? m.device : S.device;
      S.deviceId = m.deviceId || S.deviceId; S.deviceMac = m.deviceMac || S.deviceMac;
      S.deviceVerified = m.deviceVerified ?? S.deviceVerified;
      S.expectedDeviceId = m.expectedDeviceId || S.expectedDeviceId;
      S.lastDataAt = m.lastDataAt !== undefined ? m.lastDataAt : S.lastDataAt;
      S.boardTs = m.boardTs || S.boardTs; S.boardIso = m.boardIso || S.boardIso;
      S.seq = m.seq ?? S.seq;
      S.stale = !!m.stale;
      S.reportPaused = !!m.reportPaused;
      COLLECT.reportPaused = !!m.reportPaused;
      // 串口状态变化会直接影响「回应能否送达」
      HELP.channelReady = !!m.portOpen;
      renderHelpChannel();
      if (m.config) {
        els.chkAuto.checked = !!m.config.autoReconnect;
        els.baudSelect.value = String(m.config.baudRate || 115200);
      }
      renderStatus();
      renderCollectMode();
      return;
    }

    if (m.type === 'sample') {
      S.stale = false; S.live = true;
      S.deviceId = m.device_id || S.deviceId; S.deviceMac = m.device_mac || S.deviceMac;
      S.deviceVerified = m.device_verified ?? S.deviceVerified;
      S.expectedDeviceId = m.expectedDeviceId || S.expectedDeviceId;
      S.boardTs = m.board_ts != null ? m.board_ts : S.boardTs;
      S.boardIso = m.board_iso || S.boardIso; S.seq = m.seq ?? S.seq;
      S.lastDataAt = m.ts || Date.now();
      captureLink(m.fields || {});
      renderSample(m.fields || {}, m.ts);
      renderStatus();
      return;
    }

    // 远程采集：请求状态变化（创建/下发/回执/完成/超时）
    if (m.type === 'collect') {
      renderCollect(m.request);
      return;
    }

    // 教学求助：状态变化（收到求助 / 回应下发 / 板端回执 / 取消）
    if (m.type === 'help') {
      HELP.channelReady = !!(m.help && m.help.channelReady);
      renderHelp(m.help);
      return;
    }

    // 语音链路：阶段推进广播（板端上传 WAV / 其它页面推进 / 本页 Post 后回推）
    if (m.type === 'voice') {
      voiceApplySnapshot(m.voice, true);
      return;
    }

    if (m.type === 'stale') {
      S.live = false; S.stale = true;
      S.lastDataAt = m.lastDataAt || S.lastDataAt;
      S.boardTs = m.boardTs != null ? m.boardTs : S.boardTs;
      renderStatus();
      return;
    }

    if (m.type === 'cleared') {
      S.connected = false; S.live = false; S.stale = false; S.transport = null; S.device = null;
      S.deviceId = null; S.deviceMac = null; S.deviceVerified = null; S.expectedDeviceId = null;
      S.lastDataAt = null; S.boardTs = null; S.boardIso = null; S.seq = null; S.portOpen = false;
      clearAllData();
      renderStatus();
      return;
    }

    if (m.type === 'raw') { appendRaw(m.ts, m.text, m.ok); return; }
    // 服务端把原始日志按 250ms 合并成批，这里一次性入队（appendRaw 内部还会再合并到一帧）
    if (m.type === 'raw-batch') {
      for (const it of (m.items || [])) appendRaw(it.ts, it.text, it.ok);
      return;
    }
  };

  ws.onclose = () => {
    S.connected = false; S.live = false; S.device = null; S.lastDataAt = null; S.portOpen = false;
    clearAllData(); renderStatus();
    setTimeout(connect, 1500);
  };

  ws.onerror = () => { try { ws.close(); } catch (_) {} };
}

loadPorts();
setInterval(loadPorts, 4000);
renderStatus();
loadCollect();
renderCollectMode();
loadHelp();
// 语音链路：每 3 秒轮询一次服务端全链状态（WS 推送之外的第二重保险，
// 板端上传 WAV 时 WS 可能正好断开）。只在语音页轮询，避免无谓请求。
renderVoiceSegments();
setInterval(() => { if (S.page === 'voice') voicePoll(); }, 3000);
/* ================= 第 10 周：多源状态 ================= */
const SRC = { sources: [], now: null };
const SRC_NAME = { motion: '运动 / 惯性', network: '网络', position: '定位 / GNSS' };
const SRC_STATUS_TEXT = { not_attempted: '未尝试', no_fix: '无有效解', success: '成功', stale: '陈旧', failed: '失败' };
function srcStatusClass(s) {
  if (s === 'success') return 'tag tag-ok';
  if (s === 'stale' || s === 'no_fix') return 'tag tag-warn';
  if (s === 'failed') return 'tag tag-err';
  return 'tag';
}
function fmtAge(ms) { if (ms == null) return '—'; if (ms < 1000) return ms + ' ms'; return (ms / 1000).toFixed(1) + ' s'; }
function srcSample(src, s) {
  if (!s || !s.sample) return '—';
  const x = s.sample;
  if (src === 'motion') return `acc (${x.acc_x_g != null ? x.acc_x_g : '?'}, ${x.acc_y_g != null ? x.acc_y_g : '?'}, ${x.acc_z_g != null ? x.acc_z_g : '?'}) g`;
  if (src === 'network') return `rssi ${x.rssi != null ? x.rssi : '—'} dBm · ${x.transport || '—'}`;
  if (src === 'position') return `lat ${x.lat}, lon ${x.lon}${x.label ? ' · ' + x.label : ''}`;
  return JSON.stringify(x);
}
function renderSources() {
  if (!els.sourcesGrid) return;
  const list = SRC.sources || [];
  if (els.sourcesTag) {
    const anyStale = list.some((s) => s.status === 'stale');
    const anyBad = list.some((s) => s.status === 'failed');
    els.sourcesTag.textContent = anyBad ? '有失败来源' : anyStale ? '有陈旧数据' : '正常';
    els.sourcesTag.className = 'tag' + (anyBad ? ' tag-err' : anyStale ? ' tag-warn' : ' tag-ok');
  }
  if (els.sourcesNote) {
    const net = list.find((s) => s.source === 'network');
    const pos = list.find((s) => s.source === 'position');
    if (net && pos && net.status === 'success' && pos.status !== 'success') {
      els.sourcesNote.textContent = '⚠ 网络在线（rssi ' + (net.sample && net.sample.rssi != null ? net.sample.rssi : '—') + '），但位置未更新（position：' + (SRC_STATUS_TEXT[pos.status] || pos.status) + '）。两者独立，不能把旧位置当当前。';
    } else {
      els.sourcesNote.textContent = '各来源独立状态；数据年龄按「观测时间」计算，补传旧数据显示为陈旧。';
    }
  }
  els.sourcesGrid.innerHTML = (list || []).map((s) => {
    const rows = [
      ['观测时间', s.observed_at ? new Date(s.observed_at).toLocaleString('zh-CN', { hour12: false }) : '—'],
      ['接收时间', s.received_at ? new Date(s.received_at).toLocaleString('zh-CN', { hour12: false }) : '—'],
      ['数据年龄', fmtAge(s.age_ms)],
      ['当前样本', srcSample(s.source, s)],
    ];
    let extra = '';
    if (s.source === 'position' && s.last_fix) {
      const old = s.last_fix;
      extra = '<div class="src-lastfix">上次有效位置：<b>' + escHtml(String(old.sample && old.sample.lat)) + ', ' + escHtml(String(old.sample && old.sample.lon)) + '</b>（观测于 ' + escHtml(new Date(old.observed_at).toLocaleString('zh-CN', { hour12: false })) + '，' + escHtml(fmtAge(Math.max(0, Date.now() - old.observed_at))) + '前） · 本次：' + escHtml(SRC_STATUS_TEXT[s.status] || s.status) + '</div>';
    } else if (s.source === 'position' && s.status !== 'success') {
      extra = '<div class="src-lastfix">无有效位置（不补造坐标）</div>';
    }
    return '<div class="src-card" data-src="' + escHtml(s.source) + '">' +
      '<div class="src-head"><span class="src-name">' + escHtml(SRC_NAME[s.source] || s.source) + '</span>' +
      '<span class="' + srcStatusClass(s.status) + '">' + escHtml(SRC_STATUS_TEXT[s.status] || s.status) + '</span></div>' +
      '<div class="src-rows">' + rows.map((r) => '<div class="src-kv"><span class="src-k">' + escHtml(r[0]) + '</span><span class="src-v">' + escHtml(String(r[1])) + '</span></div>').join('') + '</div>' +
      extra + '</div>';
  }).join('');
}
async function loadSources() {
  try {
    const j = await (await fetch('/api/sources')).json();
    SRC.sources = j.sources || []; SRC.now = j.now || Date.now();
    renderSources();
  } catch (_) { if (els.sourcesNote) els.sourcesNote.textContent = '读取多源状态失败'; }
}
async function injectSource(body, note) {
  try {
    const r = await (await fetch('/api/sources/observe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    if (els.srcReplayNote) els.srcReplayNote.textContent = r.ok ? ('已注入：' + note) : ('注入失败：' + (r.error || ''));
    await loadSources();
  } catch (e) { if (els.srcReplayNote) els.srcReplayNote.textContent = '注入失败：' + e.message; }
}
if (els.btnSrcFreshFix) els.btnSrcFreshFix.onclick = () => injectSource({ source: 'position', status: 'success', observed_at: Date.now(), lat: 31.2304, lon: 121.4737, label: '回放样例位置' }, '新位置（回放）');
if (els.btnSrcNoFix) els.btnSrcNoFix.onclick = () => injectSource({ source: 'position', status: 'no_fix', observed_at: Date.now() }, 'no_fix（回放·无有效解，不是设备故障）');
if (els.btnSrcOldFix) els.btnSrcOldFix.onclick = () => injectSource({ source: 'position', status: 'success', observed_at: Date.now() - 120000, lat: 31.2304, lon: 121.4737, label: '2 分钟前的旧位置' }, '旧位置（2 分钟前·回放）');
setInterval(() => { if (S.page === 'sources') loadSources(); }, 2000);

/* ================= 第 11 周：交互上下文 ================= */
const CTX = { data: null };
const CTX_DERIVED_TEXT = {
  motion: { moving: '移动', still: '静止', unknown: '未知' },
  position: { current: '当前位置', stale: '陈旧', no_fix: '无有效解', missing: '缺失' },
  network: { online: '在线', unknown: '未知' },
  camera: { ok: '可用', blocked: '遮挡/不可用', unknown: '未知' },
};
function ctxBadge(kind, val) {
  const txt = (CTX_DERIVED_TEXT[kind] || {})[val] || val;
  const good = (val === 'moving' || val === 'online' || val === 'current' || val === 'ok');
  const cls = good ? 'tag tag-ok' : 'tag tag-warn';
  return `<span class="${cls}">${escHtml(txt)}</span>`;
}
function fmtTs(ts) { return ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '—'; }
function renderContext() {
  const d = CTX.data; if (!els.ctxObs || !d) return;
  const der = d.derived || {};
  const conflicts = d.conflicts || [], pending = d.pending || [];
  if (els.ctxTag) { els.ctxTag.textContent = conflicts.length ? '有冲突' : (pending.length ? '待确认' : '正常'); els.ctxTag.className = 'tag ' + (conflicts.length ? 'tag-err' : pending.length ? 'tag-warn' : 'tag-ok'); }
  if (els.ctxNote) els.ctxNote.textContent = `派生：运动=${(CTX_DERIVED_TEXT.motion[der.motion] || der.motion)}，位置=${(CTX_DERIVED_TEXT.position[der.position] || der.position)}，网络=${(CTX_DERIVED_TEXT.network[der.network] || der.network)}，画面=${(CTX_DERIVED_TEXT.camera[der.camera] || der.camera)} · 生成于 ${fmtTs(d.generated_at)}`;
  if (els.ctxRule) els.ctxRule.textContent = d.rule_version || '—';
  if (els.ctxObs) els.ctxObs.innerHTML = (d.observations || []).map((o) => `<div class="ctx-item"><b>${escHtml(o.source)}</b> <span class="ctx-dim">${escHtml(o.status)}</span><div class="ctx-sub">观测 ${fmtTs(o.observed_at)} · 接收 ${fmtTs(o.received_at)} · 年龄 ${o.age_ms != null ? Math.round(o.age_ms) + ' ms' : '—'}</div></div>`).join('');
  if (els.ctxDerived) els.ctxDerived.innerHTML = ['motion', 'position', 'network', 'camera'].map((k) => `<div class="ctx-item"><span class="ctx-k">${k}</span> ${ctxBadge(k, der[k])}</div>`).join('');
  if (els.ctxKnown) els.ctxKnown.innerHTML = '<div class="ctx-h2">已知事实</div>' + (d.known_facts || []).map((f) => `<div class="ctx-item"><span class="tag ${f.kind === 'derived' ? 'tag-warn' : 'tag'}">${f.kind === 'derived' ? '推断' : '观测'}</span> ${escHtml(f.text)}<div class="ctx-sub">来源 ${escHtml(f.source || '—')} · 更新 ${f.observed_at ? fmtTs(f.observed_at) : '—'} · 规则 ${escHtml(f.rule_version || '—')}</div></div>`).join('');
  if (els.ctxPending) els.ctxPending.innerHTML = '<div class="ctx-h2">待确认</div>' + (pending.length ? pending.map((p) => `<div class="ctx-item ctx-pending">？ ${escHtml(p.question)}<div class="ctx-sub">原因：${escHtml(p.reason || '')}</div></div>`).join('') : '<div class="ctx-dim">无（所有来源新鲜且无冲突）</div>');
  if (els.ctxConflicts) els.ctxConflicts.innerHTML = conflicts.length ? '<div class="ctx-h2">冲突</div>' + conflicts.map((c) => `<div class="ctx-item ctx-conflict">⚠ ${escHtml(c.detail || c.type)}</div>`).join('') : '';
}
async function loadContext() { try { const j = await (await fetch('/api/context')).json(); CTX.data = j; renderContext(); } catch (_) { if (els.ctxNote) els.ctxNote.textContent = '读取上下文失败'; } }
loadContext();
setInterval(() => { if (S.page === 'context') loadContext(); }, 3000);

/* ================= 第 12 周：用户偏好 ================= */
const PREFS = { data: null };
function renderPrefs() {
  const d = PREFS.data; if (!els.prefsMuted || !d) return;
  const prefs = d.prefs || { muted: {}, snoozed: {} };
  const mutedKeys = Object.keys(prefs.muted || {}), snoozeKeys = Object.keys(prefs.snoozed || {});
  if (els.prefsTag) { els.prefsTag.textContent = '版本 v' + d.version; els.prefsTag.className = 'tag ' + ((mutedKeys.length + snoozeKeys.length) ? 'tag-warn' : 'tag-ok'); }
  if (els.prefsNote) els.prefsNote.textContent = `当前偏好版本 v${d.version}；静默 ${mutedKeys.length} 项，稍后 ${snoozeKeys.length} 项。`;
  if (els.prefsMuted) {
    const rows = [...mutedKeys.map((k) => `<div class="ctx-item"><b>${escHtml(k)}</b><div class="ctx-sub">静默至重置</div></div>`),
      ...snoozeKeys.map((k) => `<div class="ctx-item"><b>${escHtml(k)}</b><div class="ctx-sub">稍后至 ${fmtTs(prefs.snoozed[k])}</div></div>`)];
    els.prefsMuted.innerHTML = rows.length ? rows.join('') : '<div class="ctx-dim">无（全部按默认提醒）</div>';
  }
  if (els.prefsVersions) { const vs = (d.versions || []).slice(-8).reverse(); els.prefsVersions.innerHTML = '<div class="ctx-h2">版本</div>' + vs.map((v) => `<div class="ctx-item">v${v.version} · ${escHtml(v.action)}${v.key ? ' · ' + escHtml(v.key) : ''}<div class="ctx-sub">${fmtTs(v.at)}</div></div>`).join(''); }
  if (els.prefsStats) { const s = d.stats || {}; els.prefsStats.innerHTML = '<div class="ctx-h2">统计</div>' + `<div class="ctx-item">静默检查 ${s.checks || 0} · 被静默命中 ${s.suppressedHits || 0} · 反馈次数 ${s.feedback || 0}</div>`; }
}
async function loadPrefs() { try { const j = await (await fetch('/api/preferences')).json(); PREFS.data = j; renderPrefs(); } catch (_) { if (els.prefsNote) els.prefsNote.textContent = '读取偏好失败'; } }
async function postPrefs(path, body) {
  try { const j = await (await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })).json(); if (els.prefResult) els.prefResult.textContent = j.ok ? ('已提交 → 版本 v' + (j.version != null ? j.version : '?')) : ('失败：' + (j.error || '')); await loadPrefs(); } catch (e) { if (els.prefResult) els.prefResult.textContent = '失败：' + e.message; }
}
if (els.btnPrefApply) els.btnPrefApply.onclick = () => { const key = els.prefEventKey && els.prefEventKey.value.trim(); const decision = els.prefDecision ? els.prefDecision.value : 'ignore'; const ttl = els.prefTtl && els.prefTtl.value.trim(); postPrefs('/api/preferences/feedback', { event_key: key, decision: decision, ttl_ms: ttl ? Number(ttl) : undefined }); };
if (els.btnPrefReset) els.btnPrefReset.onclick = () => postPrefs('/api/preferences/reset', {});
if (els.btnPrefRollback) els.btnPrefRollback.onclick = () => { const cur = (PREFS.data && PREFS.data.version) || 0; postPrefs('/api/preferences/rollback', { version: Math.max(0, cur - 1) }); };
loadPrefs();
setInterval(() => { if (S.page === 'prefs') loadPrefs(); }, 4000);

/* ================= 第 13 周：运行位置与能力 ================= */
const CAPS = { data: null };
function renderCaps() {
  const d = CAPS.data; if (!els.capsDevice || !d) return;
  const g = d.groups || { device: [], edge_host: [], cloud: [] };
  if (els.capsTag) { const off = d.mode === 'offline'; els.capsTag.textContent = off ? '离线' : '在线'; els.capsTag.className = 'tag ' + (off ? 'tag-warn' : 'tag-ok'); }
  if (els.capsNote) els.capsNote.textContent = `模式：${d.mode === 'offline' ? '离线（云端已降级）' : '在线'}；断网后设备端与近端边缘主机仍可用。`;
  const item = (c) => `<div class="ctx-item"><span class="tag ${c.available ? 'tag-ok' : 'tag-warn'}">${c.available ? '可用' : '不可用'}</span> ${escHtml(c.name)}<div class="ctx-sub">${escHtml(c.runsOn)} · ${escHtml(c.statusNote || '')}</div></div>`;
  if (els.capsDevice) els.capsDevice.innerHTML = (g.device || []).map(item).join('');
  if (els.capsEdge) els.capsEdge.innerHTML = (g.edge_host || []).map(item).join('');
  if (els.capsCloud) els.capsCloud.innerHTML = (g.cloud || []).map(item).join('');
}
async function loadCaps() { try { const j = await (await fetch('/api/capabilities')).json(); CAPS.data = j; renderCaps(); } catch (_) { if (els.capsNote) els.capsNote.textContent = '读取能力失败'; } }
async function setCapsMode(offline) { try { const j = await (await fetch('/api/capabilities/mode', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offline }) })).json(); CAPS.data = j; renderCaps(); } catch (_) { /* ignore */ } }
if (els.btnCapsOffline) els.btnCapsOffline.onclick = () => setCapsMode(true);
if (els.btnCapsOnline) els.btnCapsOnline.onclick = () => setCapsMode(false);
if (els.btnTargetInfer) els.btnTargetInfer.onclick = async () => {
  try { const j = await (await fetch('/api/target-infer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json(); if (els.targetInferResult) els.targetInferResult.textContent = j.ok ? (`runner=${j.runner} · ${j.label || ''} · ${j.usability ? ('可用性=' + j.usability + ' ') : ''}${j.note || ''}`) : ('失败：' + (j.error || '')); } catch (e) { if (els.targetInferResult) els.targetInferResult.textContent = '失败：' + e.message; }
};
loadCaps();
setInterval(() => { if (S.page === 'caps') loadCaps(); }, 5000);

/* ================= 第 14 周：离线待同步 ================= */
const SYNC = { data: null };
const SYNC_REMOTE_TEXT = { online: '在线', offline: '离线', simulated_offline: '注入断网', unconfigured: '未配置远端（无 VPS）', loopback_mock: '回环模拟远端' };
function renderSync() {
  const d = SYNC.data; if (!els.syncList || !d) return;
  const c = d.counts || {};
  if (els.syncTag) { els.syncTag.textContent = SYNC_REMOTE_TEXT[d.remote] || d.remote; els.syncTag.className = 'tag ' + (d.remote === 'online' ? 'tag-ok' : 'tag-warn'); }
  if (els.syncNote) els.syncNote.textContent = `远端：${SYNC_REMOTE_TEXT[d.remote] || d.remote}${d.loopbackDemo ? '（回环模拟，非真实 VPS）' : ''} · 本地已保存 ≠ 远端已接收`;
  if (els.syncCounts) els.syncCounts.textContent = `待发送 ${c.pending || 0} · 发送中 ${c.sending || 0} · 已接收 ${c.acked || 0} · 失败 ${c.failed || 0} · 过期 ${c.expired || 0} · 丢弃 ${c.dropped || 0}`;
  if (els.syncDropped) els.syncDropped.innerHTML = (d.dropped && d.dropped.length) ? ('<span style="color:var(--bad)">⚠ 队列满已丢弃 ' + d.dropped.length + ' 条（不静默）：' + d.dropped.slice(-3).map((x) => escHtml(x.dropped_id + '@' + new Date(x.observed_at).toLocaleTimeString())).join('，') + '</span>') : '';
  if (els.syncList) {
    els.syncList.innerHTML = '<div class="ctx-h2">队列</div>' + (d.messages || []).slice().reverse().map((m) => `<div class="ctx-item"><b>${escHtml(m.id)}</b> <span class="tag ${m.status === 'acked' ? 'tag-ok' : 'tag-warn'}">${escHtml(m.status)}</span>${m.backfill ? ' <span class="tag tag-warn">补传</span>' : ''}<div class="ctx-sub">${escHtml(m.kind)} · 原始 ${fmtTs(m.observed_at)}${m.acked_at ? ' · 补传 ' + fmtTs(m.acked_at) : ''}${m.last_error ? ' · ' + escHtml(m.last_error) : ''}</div></div>`).join('');
  }
}
async function loadSync() { try { const j = await (await fetch('/api/sync/status')).json(); const q = await (await fetch('/api/outbox?limit=50')).json(); SYNC.data = Object.assign({}, j, { messages: q.messages, dropped: q.dropped || j.dropped, counts: q.counts || j.counts }); renderSync(); } catch (_) { if (els.syncNote) els.syncNote.textContent = '读取同步状态失败'; } }
async function syncPost(path, body) { try { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); await loadSync(); return r; } catch (_) { return null; } }
if (els.btnSyncEnqueueObs) els.btnSyncEnqueueObs.onclick = () => syncPost('/api/outbox/enqueue', { kind: 'observation', payload: { demo: true }, observed_at: Date.now() });
if (els.btnSyncEnqueueCmd) els.btnSyncEnqueueCmd.onclick = () => syncPost('/api/outbox/enqueue', { kind: 'command', payload: { cmd: 'collect' } });
if (els.btnSyncRetry) els.btnSyncRetry.onclick = () => syncPost('/api/sync/retry', {});
if (els.btnSyncOffline) els.btnSyncOffline.onclick = () => syncPost('/api/sync/mode', { offline: true });
if (els.btnSyncOnline) els.btnSyncOnline.onclick = () => syncPost('/api/sync/mode', { offline: false });
loadSync();
setInterval(() => { if (S.page === 'sync') loadSync(); }, 3000);

connect();

})();
