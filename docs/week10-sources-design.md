# 第 10 周设计规格：区分传感器观测与当前状态

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：第 1 周数据链路（IMU/WiFi/板端时间戳）。日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**定位、运动和网络信息不是同时到达，怎样避免把旧数据当成当前状态？**

目标：在既有数据链路上，给**每个来源独立建模**（状态 + 观测时间/接收时间 + 数据年龄），明确区分：

- **未尝试**（从未采到）/ **无有效解**（如 GNSS no_fix，不是设备故障）/ **成功** / **陈旧**（有过成功但已过期）/ **失败**（本次尝试失败）；
- **观测时间 ≠ 接收时间**：补传/迟到的数据按**原观测时间**解释，不按到达时间冒充新鲜；
- **不补造**：无有效位置时位置为空，绝不生成坐标。

## 2. 需求拆解（课程逐条 → 落地）

| 课程要求 | 落地 |
|---|---|
| 沿用第 1 周链路，逐项增加定位/惯性/网络来源 | 三个来源：`motion`（IMU，真实板端）、`network`（WiFi rssi/transport，真实板端）、`position`（GNSS 无硬件 → 回放注入，缺失源明确标注） |
| 独立采集、观测与接收时间 | 每个来源独立记录 `observed_at`（来源自身观测时间）与 `received_at`（服务端接收时间） |
| 区分未尝试/失败/成功/陈旧 | 状态机：`not_attempted / no_fix / success / stale / failed` |
| 各来源独立状态与数据年龄显示 | 多源状态页：每个来源一张卡，显示状态徽章、观测/接收时间、实时变化的数据年龄 |
| 对比「有旧位置但本次 no_fix」「网络在线但位置未更新」 | 位置源保留 `last_fix`（上次有效位置+其观测时间），与本次 `no_fix` 并列展示；网络成功与位置未更新各自独立 |
| 保留原始观测 | 原始观测写入 `data/sources/observations.ndjson`（gitignore），可回查 |
| 当堂①：补传按原观测时间解释 | 数据年龄用 `observed_at` 计算；迟到数据不会被当成「刚刚」 |
| 当堂②：GNSS 无有效解不写成设备故障 | `no_fix` 是独立状态，文案明确「无有效定位解（不是设备故障）」 |
| 当堂③：无证据不补造位置 | 位置为空对象/ null，UI 不显示任何坐标 |
| 备用：缺源用明确来源回放；已有真实源至少一项现场复验 | `position` 走回放注入；`motion`/`network` 用真实板端数据现场复验 |

## 3. 设计

### 3.1 来源与状态机

| 来源 | 现实性 | 数据 |
|---|---|---|
| `motion` 惯性/运动 | 真实板端（QMA7981） | `acc_x_g/acc_y_g/acc_z_g`（及 m/s²）、observed_at=板端时间戳 |
| `network` 网络 | 真实板端 | `rssi`、transport（serial/wifi）、connected |
| `position` 定位 | **无 GNSS 硬件** → 回放教学数据（明确标注 source=replay） | `lat/lon/label`（仅当有有效解） |

单个来源状态判定（`lib/source-status.js`）：

```
无任何观测                         -> not_attempted（未尝试）
最后一次观测 status=no_fix          -> no_fix（无有效解，不是设备故障）
最后一次观测 status=failed          -> failed（本次尝试失败）
最后一次 status=success:
    age = now - observed_at
    age <= staleAfter               -> success
    age >  staleAfter               -> stale（陈旧）
```

- 每次 `observe()` 记录 `{source, observed_at, received_at, status, sample, raw}`；
- `position` 额外维护 `last_fix`（最近一次 success 的位置与其观测时间），供「有旧位置但本次 no_fix」对照；
- **不补造**：`position` 无 success 观测时 `sample` 为空、`last_fix` 为 null。

### 3.2 时间语义

- `observed_at`：来源自己的观测时间（板端 `ts`；回放时由注入方显式给出）。
- `received_at`：服务端收到该观测的时刻。
- `age_ms = now - observed_at`（不是 `now - received_at`）。补传的旧数据 age 会很大 → 正确显示为陈旧，而不是「刚刚」。

### 3.3 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/sources` | 三个来源的状态、观测/接收时间、age、样本、position.last_fix |
| POST | `/api/sources/observe` | **仅回放教学用**：`{source:'position', observed_at, status:'success'|'no_fix'|'failed', lat?,lon?,label?}`，标记 `replay=true` |
| GET | `/api/sources/observations` | 最近原始观测（含两时间） |

其它来源（motion/network）由板端帧自动更新，**不接受外部注入**（避免污染真实源）。

### 3.4 配置

```json
{ "sourcesStaleMs": { "motion": 2000, "network": 8000, "position": 60000 } }
```

### 3.5 前端：多源状态页

新增导航页「多源」：
- 每个来源一张卡：状态徽章（未尝试/无有效解/成功/陈旧/失败）、**观测时间**、**接收时间**、**数据年龄**（每秒刷新）、样本摘要。
- 对比提示：
  - `network` 成功但 `position` 非成功 → 顶部提示「网络在线，但位置未更新」；
  - `position` 有 `last_fix` 但当前 `no_fix` → 卡内展示「上次有效位置（旧，xx 前）」与「本次：无有效解」并列。
- 回放控件（教学）：注入「no_fix」「旧位置（带很早的 observed_at）」各一个按钮。
- **无位置时不渲染任何坐标**；`position` 无硬件时明确标「未尝试 / 缺少 GNSS 源（回放教学）」。

## 4. 当堂验证与测试

- **补传按原观测时间**：注入 `observed_at = now-120s` 的 success → 显示 stale、age≈120s（不是 0）。
- **no_fix ≠ 故障**：注入 no_fix → 状态「无有效解」，文案不写「设备故障」。
- **无证据不补造**：无 success 位置 → sample 为空、页面无坐标。
- **网络在线但位置未更新**：motion/network success，position not_attempted → 提示正确。
- 单元测试（`test/source-status-test.js`）+ 接口集成（`test/sources-api-test.js`）+ 前端契约（`test/sources-ui-test.js`）。

## 5. 与「前面遗留问题」的关系

- 本轮**能解决**：旧数据冒充当前（数据年龄/陈旧）、缺失源明确标注（无 GNSS 不假定在线）、观测/接收时间分离、无证据不造位置。
- 仍需硬件/服务、本轮不解决：VPS 部署、板端纯 WiFi 干净证据、真机音频验收、实体应答键、第 6 周 `capture_end_ms`（需烧固件）。

## 6. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/source-status.js` | 新增：来源状态机（observe/get/list、no_fix、stale、last_fix、双时间） |
| `server.js` | 新增 `/api/sources*`；板端帧到达时更新 motion/network；位置仅回放注入 |
| `public/{app.js,index.html,style.css}` | 新增「多源」页与卡片/年龄/对比提示/回放按钮 |
| `config.json` | 新增 `sourcesStaleMs` |
| `.gitignore` | 新增 `data/sources/` |
| `test/source-status-test.js` / `sources-api-test.js` / `sources-ui-test.js` | 新增（先红后绿） |
| `docs/week10-sources.md` | 完成记录 + 时间处理测试 + 迁移说明 |

测试纪律：先红后绿；隔离实例；全套持续全绿。
