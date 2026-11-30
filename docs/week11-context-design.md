# 第 11 周设计规格：根据多源证据组织交互上下文

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：第 10 周多源状态（motion/network/position 的观测/派生/年龄）。日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**系统知道「最近报告的位置」和「当前是否移动」后，应该回答什么、还应询问什么？**

目标：在第 10 周「原始观测」之上，建立**三层结构**并给出**可解释的回复 + 追问**：

1. **原始观测层**：每个来源的原始值 + 观测时间 + 接收时间 + 状态（第 10 周已具备）。
2. **派生状态层**：用**有限规则 + 有效时间窗**把观测变成状态（运动/静止/未知、位置最新/陈旧/缺失/no_fix、网络在线/未知、画面可用/遮挡）。
3. **交互决策层**：把「**已知事实**」与「**待确认信息**」分开，给出回答与追问；保留证据来源、更新时间、规则版本；识别冲突。

硬约束（当堂验证）：
- **摄像头遮挡不被解释为危险**（本系统不产出「危险/安全」判断）；
- **陈旧坐标不被包装成当前位置**（旧位置必须标「上次有效/非当前」）；
- **模型推断与观测明确区分**（每条事实带 `kind: observed | derived` 与规则版本）。

## 2. 三层与规则

### 2.1 派生规则（规则版本 `ctx-rules-v1`）

| 派生项 | 规则（有效时间窗） |
|---|---|
| 运动 `motion` | 观测 success 且 age ≤ 2s：`|水平加速度| > 0.3g` → `moving`，否则 `still`；否则 `unknown`（陈旧/未尝试） |
| 位置 `position` | success 且 age ≤ 60s → `current`；success 但超窗 → `stale`；`no_fix` → `no_fix`；未尝试 → `missing` |
| 网络 `network` | success 且 age ≤ 10s → `online`；否则 `unknown` |
| 画面 `camera` | 最近视觉记录 usability ∈ {blocked,overexposed,blurred} → `blocked`；usable → `ok`；无记录 → `unknown` |

> 定位融合算法、情感推断**不做**（课程明确不进入基础任务）；运动只用单条简单加速度规则，并标注 derived。

### 2.2 交互决策

- **已知事实 `known_facts`**：`{text, kind, source, observed_at, age_ms}`；`kind=observed`（原始观测）或 `derived`（规则推断）+ `rule_version`。
- **待确认 `pending`**：`{question, reason, needs}`，仅当状态不确定/缺失/冲突时产生。
- **冲突 `conflicts`**：如「运动=移动，但位置已陈旧 120s」→ 冲突提示 + 追问重定位。
- **安全边界**：任何分支都**不输出危险/安全**；camera=blocked 只表述「画面不可用（可能遮挡）」。

### 2.3 典型判定

| 输入 | 回复（已知） | 追问（待确认） |
|---|---|---|
| position=stale, motion=moving | 「当前在移动；位置是 X 秒前的旧位置，**不是当前位置**」 | 「位置较旧，是否重新定位？」 |
| camera=blocked | 「画面不可用（可能被遮挡）」**不判危险** | 「是否重拍一张？」 |
| network=online, position=missing | 「网络在线；但没有有效位置」 | 「是否上报一次位置？」 |
| 全新鲜+静止 | 「当前静止；位置最新（X 秒前）；网络在线」 | 无 |

## 3. 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/context` | 返回三层结构：observations / derived / known_facts / pending / conflicts / rule_version / generated_at |

`/api/context` 由服务端用当前 `sources.list()` + 最近视觉记录组装输入调用 `buildContext()`。

## 4. 前端：上下文页

新增「上下文」页（`data-page=context`）：
- 三块：**原始观测**（source/值/观测时间/接收时间/年龄）、**派生状态**（motion/position/network/camera 徽章 + 规则版本）、**交互决策**（已知事实列表[带来源/更新时间/observed|derived] + 待确认列表 + 冲突提示 + 规则版本）。
- 明确标注「推断（derived）」与「观测（observed）」；陈旧位置单独标「非当前位置」。

## 5. 当堂验证与测试

- 单元（`test/context-engine-test.js`）：遮挡→camera=blocked 且全输出**不含「危险/安全」**；陈旧坐标→derived.position=stale 且 known 里标「非当前」；derived 与 observed 区分 + rule_version；冲突（移动+旧位置）；缺失源→pending；全新→无 pending。
- 接口（`test/context-api-test.js`）：隔离实例注入 position 旧/no_fix + 真实 motion/network，GET /api/context 校验三层。
- 前端契约（`test/context-ui-test.js`）：页面有三层结构、observed/derived 标注、规则版本、无「危险」字样。

## 6. 备用路径

- 固定规则 + 带来源回放复现：用第 10 周 `/api/sources/observe` 注入带 observed_at 的位置回放，驱动 context 输出。
- 无法确认的状态保留为 `pending`/`unknown`，**不臆测**。

## 7. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/context-engine.js` | 新增：buildContext（三层、规则、冲突、pending、rule_version） |
| `server.js` | 新增 `/api/context`：用 sources.list + 最近视觉记录组装输入 |
| `public/{app.js,index.html,style.css}` | 新增「上下文」页 |
| `test/context-engine-test.js` / `context-api-test.js` / `context-ui-test.js` | 新增（先红后绿） |
| `docs/week11-context.md` | 完成记录 + 冲突样例 + 迁移说明 |

先红后绿；隔离实例；全套持续全绿。
