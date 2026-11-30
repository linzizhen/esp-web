# 第 15 周：处理重复、迟到与过期任务（系统联调）

> 对应课程：第 15 周「处理重复、迟到与过期任务（理论 1 + 实践 3 学时）」
> 日期：2026-11-30　类型：三课系统联调 / 异常序列回归

## 一、本周问题与答案

**问题：网络恢复后旧命令到达，系统会不会再次提醒或执行已经取消的任务？**

答案：不会。链条上已有四道闸，各自带**明确 reason**，任一故障可定位到具体环节：

| 保障 | 机制 | 定位字段 |
|---|---|---|
| 事件去重 | 帧按 `(device,seq)` 去重；help 按 `help_id+event` 去重；视觉询问按 `inference_id` 去重 | `lines.duplicate` / `reason` |
| 请求关联 | 采集/命令用 `request_id` 回环配对；旧 `request_id` 不得覆盖在飞链路 | `stale_request_id` |
| 取消优先 | 取消登记 `request_id`；迟到结果 `late_result_dropped`，不复活 | `cancelled_request_id` |
| 命令有效期 | outbox 命令超 TTL → `expired`；取消 → `cancelled`；均不发送 | `command_expired` / `cancelled` |

- 补传的**观测**仍作为历史记录保留（带原始时间，标背填/陈旧），**过期的控制任务不执行**。

## 二、冻结版本（本轮联调基准）

| 组件 | 版本 |
|---|---|
| 固件 | 2026-11-30 构建烧录（含 capture_end_ms / 实体应答键 / ack 双通道） |
| 服务/页面 | app.js v59、style.css v23；Git 标签 `v1.6.0-week14` 起的联调分支 |
| 测试 | 全套 63 文件 / 1664 项 |

## 三、确定性异常序列与结果

记录文件：[week15-anomaly-record.json](week15-anomaly-record.json)（每例含 case/component/reason/pass/detail）

| # | 异常 | 环节 / reason | 结果 |
|---|---|---|---|
| 1 | 同一帧重复到达 | frame-dedup / linesDuplicate+1 | ✅ 只处理一次 |
| 2 | 同一 help 事件重复 | help-dedup / 保持 help_id | ✅ 不重复提醒 |
| 3 | 取消后迟到结果 | cancelled-rid / late_result_dropped | ✅ 不复活 |
| 4 | 服务不可用（远端未配置） | outbox-remote / remote_not_configured | ✅ 明确失败原因 |
| 5 | 过期控制任务 | outbox-command-ttl / expired | ✅ 不执行 |
| 6 | 取消命令 | outbox-cancel / cancelled | ✅ 不发送 |
| 7 | 乱序迟到观测 | sources-stale / motion=stale | ✅ 标陈旧，不冒充实时 |

## 四、本轮修复（必修路径）

1. **help 事件按 `help_id+event` 去重**（`server.js`）：同一求助/取消事件重复到达不再重复处理（此前无 id 去重）。
2. **outbox 命令取消**（`lib/outbox.js` + `POST /api/outbox/cancel`）：取消优先级高于补传，`cancelled` 不再发送。
3. **确定性异常序列联调测试**（`test/week15-integration-test.js`，8 例 + JSON 记录）。

## 五、当堂验证

| 验证项 | 结果 |
|---|---|
| 同一事件重复到达不重复提醒 | ✅ 帧/help/询问均去重 |
| 取消/过期任务不复活 | ✅ cancelled_request_id / expired / cancelled 均不发送 |
| 任一故障能定位到具体环节 | ✅ 每例带 component + reason 码 |

## 六、个人模块承受能力

- 多源状态：重复观测按 received 排序、迟到观测按 observed_at 判陈旧；不会把旧值当实时。
- outbox：重复入队可去重（需业务侧按 id 幂等）；容量满显式告警；取消/过期不发送。
- 主动询问/偏好：按 inference_id / reason 去重与静默，重复事件不重复打扰。

## 七、剩余问题与补验安排（不掩盖）

| 项 | 状态 | 补验方式 |
|---|---|---|
| 真实 VPS 远端同步 | 未做（无 VPS） | 提供 `remoteSyncUrl` 后切换，断网/恢复用真实远端复验 |
| 4G 双链路切换 | 未做（无双链路设备） | 仅对已验证双链路设备实施；当前用状态注入，不宣称通过 |
| 纯 WiFi 脱离 USB 证据 | 未做 | 拔 USB/独立电源后取证 |
| 真机音频验收 / 目标端真实推理 / 云 ASR | 未做 | 需麦克风/目标模型/TARGET_INFER_URL/资源包 |

## 八、测试与文件

- 新增：`test/week15-integration-test.js`（8 例）；outbox 取消断言（17→19）。
- 全套：**63 个测试文件 / 1664 项断言全通过**（实跑）。
- 改动：`server.js`（help 去重、`/api/outbox/cancel`）、`lib/outbox.js`（cancel/cancelled）、`test/outbox-test.js`。
