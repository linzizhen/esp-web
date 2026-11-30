# 第 14 周：断网时明确告知，恢复后正确补传

> 对应课程：第 14 周「断网时明确告知，恢复后正确补传（理论 1 + 实践 3 学时）」
> 设计规格：[week14-sync-design.md](week14-sync-design.md)（先设计后实现）
> 完成日期：2026-11-30

## 一、本周问题与答案

**问题：没有网络时，用户怎样知道操作已在本地记录、远端还未收到？**

答案：为每条数据建立 **outbox 双重状态** —— **本地已保存（pending）≠ 远端已接收（acked）**，并给出**补传时间**与**显式容量告警**：

| 状态 | 含义 |
|---|---|
| `pending` | 本地已保存、远端待接收（**不得显示为已收**） |
| `sending` | 正在发往远端 |
| `acked` | 远端已接收（带 `acked_at` 补传时间） |
| `failed` | 受控重试失败（带错误） |
| `expired` | 命令超过有效期，不再发送 |

## 二、关键规则

- **backfill**：曾经 pending/失败、恢复后才 acked 的消息标 `backfill=true`，页面显示「原始时间 X / 补传时间 Y」，**不冒充实时**。
- **容量**：`syncMaxMessages`。观测溢出 → 丢最旧 pending 并写 `dropped` 记录（`reason:queue_full`）+ 计数（**不静默**）；命令溢出 → 拒绝新命令。
- **命令有效期**：`syncCommandTtlMs`；pending 超期 → `expired`，重试时**不发送**。
- **远端状态**：`online / simulated_offline / unconfigured（无 VPS）/ loopback_mock（回环模拟）`。

## 三、接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/sync/status` | 远端状态 + 各状态计数 + 丢弃汇总 |
| GET | `/api/outbox` | 消息列表（原始/补传时间、backfill） |
| POST | `/api/outbox/enqueue` | 演示/控制入队（observation/command） |
| POST | `/api/sync/retry` | 受控重试（flush） |
| POST | `/api/sync/mode` | `{offline}` 注入断网/恢复（明确标注） |
| POST | `/api/remote-mock/ingest` | 本地回环接收端（**模拟远端，非真实 VPS**） |

## 四、前端「同步」页

远端状态徽章 + 待发送/已接收/失败/过期/丢弃计数 + 队列（原始时间、状态、补传时间、backfill、错误）+ 丢弃告警 + 入队/重试/注入断网/恢复按钮。

## 五、当堂验证（测试锁死）

| 验证项 | 结果 |
|---|---|
| 本地缓存不显示为远端已收 | 断网入队后 `acked=0`，消息为 pending/failed |
| 缓存满或数据丢失不静默 | 容量满 → `dropped` 计数与记录可见（reason=queue_full） |
| 恢复后旧数据不冒充实时 | 恢复重试 → acked 且 `backfill=true`，原始时间≠补传时间 |
| 命令有效期 | 超期命令 → `expired`，不发送 |

## 六、测试与文件

- 新增测试：`outbox-test.js`（22）、`sync-api-test.js`（12，隔离实例）、`sync-ui-test.js`（18）。
- 全套：**62 个测试文件 / 1654 项断言全通过**（实跑）。
- 新增/改动：`lib/outbox.js`、`server.js`（`/api/sync*`、`/api/outbox*`、`/api/remote-mock/ingest`）、`public/{app.js,index.html}`（「同步」页）、`config.json`。

## 七、迁移：双重状态表达

- 迁移模块：**「本地已保存、远端待接收」双重状态 + 补传标记 + 容量告警**。
- 示例：个人项目离线时提示「已保存到本地，联网后自动上传（原始时间 X）」，恢复后显示「已补传（补传时间 Y）」，队列满显式告警。

## 八、残余（不掩盖）

1. **无 VPS / 无双链路设备**：断网/恢复用「本地回环模拟远端 + 状态注入」验证，页面明确标注；**不宣称 4G 切换通过**。
2. 真实远端同步需提供 `remoteSyncUrl`（VPS/远端接收端）后即可切换，无需改代码。
