# 第 11 周：根据多源证据组织交互上下文

> 对应课程：第 11 周「根据多源证据组织交互上下文（理论 1 + 实践 3 学时）」
> 设计规格：[week11-context-design.md](week11-context-design.md)（先设计后实现）
> 完成日期：2026-11-30

## 一、本周问题与答案

**问题：系统知道「最近报告的位置」和「当前是否移动」后，应该回答什么、还应询问什么？**

答案：建立**三层结构**，把「原始观测」变成「可解释的回复 + 追问」：

1. **原始观测层**：每来源的值 / 观测时间 / 接收时间 / 状态（第 10 周已有）；
2. **派生状态层**：用**有限规则 + 有效时间窗**把观测变成状态（`ctx-rules-v1`）；
3. **交互决策层**：**已知事实**（带来源/更新时间/observed|derived）+ **待确认**（追问）+ **冲突** + 规则版本。

## 二、派生规则（规则版本 `ctx-rules-v1`）

| 派生项 | 规则（有效时间窗） |
|---|---|
| 运动 `motion` | success 且 age ≤ 2s：合加速度偏离 1g 的量 > 0.25g → `moving`，否则 `still`；否则 `unknown` |
| 位置 `position` | success 且 age ≤ 60s → `current`；超窗/已 `stale` → `stale`；`no_fix` → `no_fix`；未尝试/失败 → `missing` |
| 网络 `network` | success 且 age ≤ 10s → `online`；否则 `unknown` |
| 画面 `camera` | 最近视觉记录 usability ∈ {blocked,overexposed,blurred} → `blocked`；usable → `ok`；无记录 → `unknown` |

> 定位融合算法与情感推断**不做**（课程明确不进入基础任务）；运动只是单条规则并标 `derived`。

## 三、交互决策

- **已知事实**：每条 `{text, kind, source, observed_at, age_ms, rule_version}`，`kind=observed|derived`，前端分别标「观测 / 推断」。
- **待确认**：仅当状态不确定/缺失/冲突时出现（位置陈旧→重定位；画面遮挡→重拍；运动未知→重采集）。
- **冲突**：如「运动=移动，但位置已陈旧 120s」→ `moving_with_stale_position` 冲突 + 追问重定位。

## 四、当堂验证（已用测试锁死）

| 验证项 | 结果 |
|---|---|
| 摄像头遮挡不被解释为危险 | `camera=blocked`；上下文**全文不含「危险/安全」**；只表述「画面不可用（可能被遮挡）」 |
| 陈旧坐标不被包装成当前位置 | `position=stale` 时只输出「上次有效位置…——不是当前位置」，**不出现「当前位置：」** |
| 模型推断与观测明确区分 | 每条事实带 `kind` 与 `rule_version`；前端标「观测 / 推断」 |
| 冲突/缺失输入 | 移动+旧位置→冲突；位置缺失→`pending` |

## 五、接口与页面

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/context` | 三层结构 + `rule_version` + `generated_at`；服务端用当前 `sources.list()` + 最近视觉记录组装 |

前端新增「上下文」页（`#context`）：三块对照（原始观测 / 派生状态 / 交互决策），展示已知事实、待确认、冲突、规则版本。

## 六、测试与文件

- 新增测试：`test/context-engine-test.js`（27）、`test/context-api-test.js`（16，隔离实例）、`test/context-ui-test.js`（19）。
- 全套：**52 个测试文件 / 1487 项断言全通过**（实跑）。
- 新增/改动：`lib/context-engine.js`、`server.js`（`/api/context`）、`public/{app.js,index.html,style.css}`（「上下文」页）。

## 七、把含糊结果改造成有证据、可澄清的反馈（迁移）

- 迁移模块：**「已知事实 + 待确认」解释策略 + 规则版本 + 冲突检测**。
- 示例：把「画面异常」这种含糊说法，改造成「摄像头画面不可用（可能遮挡），证据：最近视觉记录 usability=blocked，规则 ctx-rules-v1；是否重拍？」——有证据、可澄清、不臆断危险。

## 八、残余与缺项（不掩盖）

1. **运动判定为单条阈值规则**：仅作短期状态提示，不做定位融合/姿态解算（课程明确不要求）。
2. **位置源无 GNSS 硬件**：仍沿用第 10 周「回放教学」；真实定位接入后同接口可用。
