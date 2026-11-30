'use strict';
/**
 * 第 13 周：离线本地意图（规则基础反馈）
 * 联网不可用时给「本地基础反馈」，不依赖 LLM；不执行需要外网的增强。
 */
function localIntent(text, state) {
  const t = String(text || '').replace(/\s+/g, '');
  const f = (state && state.fields) || {};
  if (/温度|多少度|热不热/.test(t)) {
    const v = f.temp_c != null ? f.temp_c : (f.temperature != null ? f.temperature : null);
    return { tool: 'query', reply: v != null ? `当前温度 ${v}℃（本地读取，未联网）` : '暂无温度数据（本地读取）' };
  }
  if (/状态|情况|怎么样|在线/.test(t)) {
    return { tool: 'status', reply: `本地状态：${state && state.connected ? '已连接' : '未连接'}，序号 ${(state && state.seq) || '—'}（本地）` };
  }
  if (/采集|重采|再采|采一次/.test(t)) {
    return { tool: 'collect_once', reply: '离线模式：暂不发起远程采集，仅本地反馈；恢复联网后可重试' };
  }
  if (/快照|拍照|拍一|图像/.test(t)) {
    return { tool: 'snapshot', reply: '离线模式：抓拍由设备端本地完成，页面可继续请求（本地）' };
  }
  if (/帮助|怎么用|我该说|能做什么/.test(t)) {
    return { tool: 'help', reply: '本地可识别：温度 / 状态 / 采集 / 快照 / 帮助' };
  }
  return { tool: 'unknown', reply: '本地只支持：温度、状态、采集、快照、帮助（联网后可增强理解）' };
}
module.exports = { localIntent };
