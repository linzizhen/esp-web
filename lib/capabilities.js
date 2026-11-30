'use strict';
/**
 * 第 13 周：运行位置能力目录（device / edge_host / cloud）
 * 离线模式只影响 requiresNetwork 的云端能力；设备端与近端边缘主机保持可用。
 */
const CATALOG = [
  { id: 'imu_collect', name: 'IMU/温度/RSSI 采集', runsOn: 'device', requiresNetwork: false, note: '板端采集' },
  { id: 'button_help', name: '按键 / 教学求助', runsOn: 'device', requiresNetwork: false, note: '板端输入' },
  { id: 'led_screen', name: 'LED / 屏幕反馈', runsOn: 'device', requiresNetwork: false, note: '板端输出' },
  { id: 'camera_capture', name: '摄像头抓拍', runsOn: 'device', requiresNetwork: false, note: '板端抓拍' },
  { id: 'board_ts', name: '板端时间戳 / 看门狗', runsOn: 'device', requiresNetwork: false, note: '板端' },
  { id: 'local_image_metrics', name: '本地图像指标 / 可用性判定', runsOn: 'edge_host', requiresNetwork: false, note: '本机 Pillow' },
  { id: 'local_scene_rule', name: '规则场景粗分类', runsOn: 'edge_host', requiresNetwork: false, note: '本机规则' },
  { id: 'local_asr', name: '本地语音识别（Vosk）', runsOn: 'edge_host', requiresNetwork: false, note: '本机离线 ASR' },
  { id: 'local_intents', name: '本地意图基础反馈', runsOn: 'edge_host', requiresNetwork: false, note: '本机规则意图' },
  { id: 'context_prefs', name: '多源状态 / 上下文 / 偏好', runsOn: 'edge_host', requiresNetwork: false, note: '本机服务' },
  { id: 'llm_nl', name: 'LLM 自然语言增强', runsOn: 'cloud', requiresNetwork: true, fallback: 'local_intents', note: '智谱 glm-4.5-flash' },
  { id: 'cloud_vlm', name: '云端 VLM 场景标签', runsOn: 'cloud', requiresNetwork: true, fallback: 'local_image_metrics', note: '智谱 glm-4v-flash' },
  { id: 'cloud_asr', name: '云端语音识别（GLM-ASR）', runsOn: 'cloud', requiresNetwork: true, fallback: 'local_asr', note: '智谱 ASR' },
];

function createCapabilities(opts = {}) {
  let offline = !!opts.offline;
  function setOffline(v) { offline = !!v; }
  function isOffline() { return offline; }
  function list(over = {}) {
    const cloudReachable = over && over.cloudReachable === false ? false : true;
    return CATALOG.map((c) => {
      const available = c.requiresNetwork ? (!offline && cloudReachable) : true;
      let statusNote;
      if (!c.requiresNetwork) statusNote = '本地可用';
      else if (offline) statusNote = '需联网，已降级到 ' + (c.fallback || '本地');
      else if (!cloudReachable) statusNote = '需联网，当前不可达，已降级到 ' + (c.fallback || '本地');
      else statusNote = '需联网';
      return Object.assign({}, c, { available, statusNote });
    });
  }
  function groups(over = {}) {
    const out = { device: [], edge_host: [], cloud: [] };
    for (const c of list(over)) { if (out[c.runsOn]) out[c.runsOn].push(c); }
    return out;
  }
  return { setOffline, isOffline, list, groups };
}

module.exports = { createCapabilities, CATALOG };
