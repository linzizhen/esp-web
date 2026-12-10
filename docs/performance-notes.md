# 性能与健壮性优化记录（2026-11-30）

## 一、发现的问题（真实数据驱动）

用真实运行数据体检后发现三处真实缺陷，不是"感觉慢"：

| 问题 | 证据 |
|---|---|
| ① 多源观测文件无界增长 | `data/sources/observations.ndjson` 已达 **47.2MB / 282,657 行**，只追加不轮转 |
| ② 启动全量加载 + 每请求全量扫描 | `source-status.js` 用 `readFileSync` 整文件解析（28 万对象常驻）；`list()` 每次对全部观测 `filter+sort` |
| ③ outbox 不落盘 | 重启后 pending/failed 全部丢失 —— 与第 14 周"本地已保存"语义矛盾 |

## 二、改动

### 1. `lib/source-status.js`

- **只读尾部**：启动用 `readTailLines()` 从文件尾分块倒读，最多读 `maxInMemory`（默认 5000）行，不再整文件进内存；
- **内存窗口**：`obs` 上限 `maxInMemory`，FIFO 淘汰，不无界增长；
- **按来源索引**：`bySource: Map<source, rec[]>`，`get()/list()` 不再全量 `filter+sort`（在单来源小集合上工作）；
- **文件轮转**：写入超过 `maxFileBytes`（默认 8MB）时轮转为 `<file>.1`（覆盖旧的 .1）。

### 2. `lib/outbox.js`

- **持久化**：每次状态变化追加一条快照到 `data/sync/outbox.ndjson`（gitignore）；启动读尾部按 `id` last-wins 回放，
  并将连续序号恢复到 `seq`，**重启后待发送消息不丢**；
- **文件轮转**：超 `maxFileBytes`（默认 4MB）轮转为 `.1`；
- 丢弃记录也落盘（`{"_drop":...}`），重启后 `dropped` 计数不丢。

### 3. `server.js`

- outbox 传入 `recordsFile = data/sync/outbox.ndjson`。

## 三、前后量化对比（同一台机、同一服务、真实 47MB 观测文件）

| 指标 | 优化前 | 优化后 | 变化 |
|---|---|---|---|
| `GET /api/sources` 中位时延 | 37.6 ms | **0.5 ms** | **约 75×** |
| `GET /api/context` 中位时延 | 34.3 ms | **0.5 ms** | **约 68×** |
| 进程内存（WorkingSet） | 169 MB | **119 MB** | **−50 MB（−30%）** |
| 启动加载观测条数 | 282,657 | ≤ 5,000 | 尾部窗口 |
| 重启后 outbox 消息 | 0（丢失） | **保留**（实测 msg-1 failed 原样恢复） | 功能修复 |

> 页面每 2–3 秒轮询 `/api/sources`、`/api/context`、`/api/sync`，这些 O(n) 扫描原本会随运行时长
> 越来越慢（n 只增不减），现在与历史总量无关。

## 四、验证

- `test/source-status-test.js`：新增 9 项断言（尾部加载 / 内存窗口 / 索引性能 / 轮转），18 → **27**；
- `test/outbox-test.js`：新增 3 项断言（跨重启保留消息与失败态），19 → **22**；
- 全套：**64 个测试文件 / 1686 项断言全通过**；
- 真实服务实测：重启后 `msg-1`（failed，原始时间 1796000000000）原样回放。

## 五、未做（如实）

- `server.js` 仍是单文件 5,600+ 行，拆分（路由/语音/视觉/同步）属于大重构，风险高于收益，**本轮不动**；
- 观测文件轮转阈值、内存窗口大小可通过 `opts` 调整，但未暴露到 `config.json`（避免配置面继续膨胀）。
