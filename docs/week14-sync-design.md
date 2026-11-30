# 第 14 周设计规格：断网时明确告知，恢复后正确补传

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：第 1 周存储链路、第 10 周多源状态、第 13 周能力/离线。日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**没有网络时，用户怎样知道操作已在本地记录、远端还未收到？**

目标：为「本地已保存、远端待接收」建立**双重状态**与**受控重试**：

- 状态：**在线(online) / 待发送(pending) / 已接收(acked) / 失败(failed) / 已过期(expired)**；
- 本地缓存**不显示为远端已收**；缓存满/丢数据**不静默隐藏**；恢复后**旧数据不冒充实时**；
- 记录**原始时间(observed_at)**与**补传时间(acked_at)**，区分原始观测保留策略与控制命令有效期。

## 2. 消息模型（outbox）

```
{ id, kind: observation|command|event, payload,
  observed_at(原始时间), created_at(本地保存),
  status: pending|sending|acked|failed|expired,
  sent_at, acked_at(补传时间), backfill(bool),
  attempts, last_error }
```

- **backfill=true**：曾经 pending/失败、恢复后才 acked；页面明确标「补传（原始时间 X，补传时间 Y）」，不当作实时。
- **容量**：`maxMessages`。观测溢出 → 丢弃最旧 pending，并落 `dropped` 记录（`reason:queue_full, dropped_id, observed_at, dropped_at`）+ 计数（不静默）；命令溢出 → 拒绝新命令并报错。
- **命令有效期**：命令 pending 超过 `commandTtlMs` → `expired`，重试时**不发送**过期命令（避免旧指令乱执行）。
- 远端状态：`online / offline / unconfigured（无 remoteSyncUrl，即无 VPS）/ simulated_offline（注入）`。

## 3. 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/sync/status` | 远端状态 + 各状态计数 + 溢出汇总 |
| GET | `/api/outbox` | 消息列表（含原始/补传时间、backfill） |
| POST | `/api/outbox/enqueue` | 演示/控制：入队一条（observation/command） |
| POST | `/api/sync/retry` | 受控重试（flush） |
| POST | `/api/sync/mode` | `{offline}` 注入断网/恢复（明确标注状态注入） |
| POST | `/api/remote-mock/ingest` | 本地回环接收端（**模拟远端，非真实 VPS**，仅用于无 VPS 时演示） |

## 4. 前端：同步页

新增「同步」页（`data-page=sync`）：
- 远端状态徽章（在线/离线/**未配置(无 VPS)**/注入断网）+ 待发送/已接收/失败/过期计数；
- 队列列表：`原始时间`、状态、`补传时间/backfill 标记`、错误；
- **缓存满/丢弃告警**（不静默）；按钮：入队演示、重试、注入断网/恢复。
- 明确文案：「本地已保存 ≠ 远端已接收」；补传数据标「补传，非实时」。

## 5. 当堂验证与测试

- 单元（`test/outbox-test.js`）：五状态流转；容量满→丢最旧观测且留 dropped 记录；命令过期 expired 不发送；backfill 标记与原始/补传时间；恢复后不冒充实时。
- 接口（`test/sync-api-test.js`）：注入断网→入队变 pending 不 acked；恢复+retry→acked 且 backfill=true；队列满→dropped 计数可见；命令超时→expired。
- 前端契约（`test/sync-ui-test.js`）：状态徽章、原始/补传时间、丢数据告警、双状态文案。
- **不宣称 4G 切换通过**（无双链路设备）；断网/恢复用明确标注的**状态注入**验证。

## 6. 备用路径

- 无 VPS/双链路 → 用**本地回环模拟远端 + 状态注入**完成断网/恢复/队列满测试，页面明确标「模拟远端 / 注入断网」，不冒充真实远程。

## 7. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/outbox.js` | 新增：队列/状态机/容量/丢弃记录/命令 TTL/backfill |
| `server.js` | `/api/sync/*`、`/api/outbox*`、`/api/remote-mock/ingest`；观测/事件入队钩子 |
| `public/{app.js,index.html,style.css}` | 新增「同步」页 |
| `test/outbox-test.js` / `sync-api-test.js` / `sync-ui-test.js` | 新增（先红后绿） |
| `docs/week14-sync.md` | 完成记录 + 断网/恢复/队列满测试 + 迁移 |

先红后绿；隔离实例；全套持续全绿；发布 `vX.Y.Z-week14`。
