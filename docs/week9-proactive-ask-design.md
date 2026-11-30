# 第 9 周设计规格：用视觉事件触发一次主动询问

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：[week8-vision.md](week8-vision.md)（视觉识别—反馈闭环已完成，v1.3.0）
> 日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**画面无法使用时，系统能否主动询问「是否重拍」，并尊重用户选择？**

目标：把第 8 周的视觉结果接成一个**事件**——当判定「画面不可用」时，系统**主动**弹出一次询问（重拍 / 不用），并保证：

- **只问一次、不反复打扰**（用户拒绝后有冷却）；
- **尊重选择**：确认→重拍；忽略→进入冷却，不再追问；
- **误判可纠正**：用户可标记「其实画面没问题」；
- **看得见运行位置**：板端采集、本机指标、云端模型（如启用）、浏览器询问，各自在哪跑要说清。

## 2. 需求拆解（课程逐条 → 落地）

| 课程要求 | 落地 |
|---|---|
| 事件触发、反馈优先级与主动询问条件 | 视觉事件 = 一次推理的 `usability/outcome`；当 `usability ∈ {blocked, overexposed, blurred}` 或 `outcome=low_score` 时判定为「画面不可用/可疑」→ 产生一次主动询问 |
| 将视觉结果接入原有任务状态 | 询问对象 `ask` 关联 `inference_id` + `shot_id`；确认重拍 → 走第 7 周 `shot` 产生新采集；纠正 → 复用第 8 周 `correct` |
| 补上确认、忽略与冷却时间 | 状态机 `pending → confirmed / ignored / timeout`；忽略或超时后进入冷却（默认 60 秒或直到下一次成功采集），冷却内不再发起 |
| 语音、视觉、实体操作协同（中期版本） | 询问可经由 **UI 按钮** / **语音口令**（「重拍」/「不用」）/ **现有实体按键**（复用现有采集键，不新增固件）响应；三者写同一状态机 |
| 首轮完整任务测试 + 按模型/端侧/交互分类定位问题 | `test/manual/week9-task-run.js` 跑完整任务时间线并输出原始记录；问题按 `model / device / interaction` 归类 |
| 当堂验证①：误判能纠正 | `/api/vision/correct` 写 `human_label`；页面可标记「其实可用」 |
| 当堂验证②：用户拒绝后不反复打扰 | 忽略后冷却期内 `createAsk` 直接返回「冷却中」，不再弹询问（断言） |
| 演示说明模型/设备/服务实际运行位置 | 页面与文档列明：采集=板端；指标=本机 python；模型=云端（默认关）；询问=浏览器 |
| 备用路径：联调故障按接口替代定位；保留完整任务、缺项补验 | 询问/推理/采集均独立接口，可单点替换定位；缺项在文档「补验清单」列出 |
| 迁移：确定期末迁移的一个交互模块及验证任务 | 选「画面不可用 → 主动询问重拍」为迁移模块，验证任务见 §7 |

## 3. 现状（第 8 周已有什么）

- `/api/vision/infer` 返回记录：`usability / usability_reason / outcome / score_calibrated / inference_id / shot_id / human_label`。
- `/api/vision/correct` 已能写人工纠正。
- 缺：**任何主动询问**——不可用结果目前只是记录下来，不会主动问用户。

## 4. 设计

### 4.1 事件与触发条件

一次推理结束后，若 `usability !== 'usable'` 或 `outcome === 'low_score'`，判为「画面不可用/可疑」事件。并非每条都问：

- **去重**：同一 `inference_id` 只产生一次询问（`ask` 记录里存 `inference_id`，已存在则复用）。
- **冷却**：若处于冷却期（有 `ignored/timeout` 的 `ask` 且未过期），不再产生新询问，返回 `{cooldown:true, until}`。

### 4.2 主动询问状态机

```
（visual event: unusable）
        │ createAsk
        ▼
     pending ──respond(confirm)──► confirmed（触发重拍）
        │
        ├──respond(ignore)──────► ignored（进入冷却）
        └──超时 askTimeoutMs────► timeout（视同忽略，进入冷却，但不记为「user rejected」）
```

- 同一时刻只允许一个 `pending`（新的不可用事件若已有 pending，则沿用，不叠加）。
- `confirmed` 后由前端触发一次 `POST /api/cam {action:'shot'}`。

### 4.3 反馈优先级

页面顶部「主动询问」横幅为**最高优先级**：出现时压过普通状态文案；用户响应后消失。错误态次之，普通状态再次。

### 4.4 尊重用户选择

- 忽略 → 记 `ignored`，冷却 `askCooldownMs`（默认 60000）内不再问；
- 超时 → 记 `timeout`，同样冷却，但**不**标成用户拒绝（页面不说「你拒绝了」）；
- 冷却到期或被新的成功采集打断后可再次询问。

### 4.5 与原有任务状态接入

- `ask` 必带 `shot_id / inference_id`，可回查「哪张图导致的询问」。
- 确认重拍 → 新 `shot` → 新 `inference`（自然形成新一轮）；旧 `ask` 标 `confirmed`。
- 纠正（`correct`）后，若标注「picture actually usable」，可把该 `ask` 标 `resolved_by_correction`，避免后续再问。

### 4.6 语音 / 视觉 / 实体 协同（中期版本）

- UI：横幅上「重拍」「不用」两个按钮。
- 语音：语音页转写命中「重拍 / 再拍 / 拍一张」→ confirm；「不用 / 算了 / 忽略 / 不用了」→ ignore（仅在存在 pending ask 时生效）。
- 实体：复用现有采集/按键触发路径（不新增固件，不烧录）；文档如实标注「实体按键未新增专用应答键」。
- 运行位置：采集=板端 OV2640；可用性指标=本机 python；场景模型=云端（默认关）；询问与决策=浏览器 + 本机服务端。

### 4.7 配置

```json
{ "visionAskEnabled": true,
  "visionAskCooldownMs": 60000,
  "visionAskTimeoutMs": 30000 }
```
默认开启（纯本地交互，不上传任何数据）。

### 4.8 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/vision/ask` | 当前 pending 询问（无则 `null`）+ 冷却状态 |
| POST | `/api/vision/ask/respond` | `{ask_id, decision: confirm|ignore, via: ui|voice|button}` |
| GET | `/api/vision/asks` | 最近询问记录（含 confirmed/ignored/timeout） |

`/api/vision/infer` 在其 `record` 基础上附带 `ask`（若产生/沿用）。

## 5. 当堂验证

1. **误判能纠正**：对一条 `blocked` 记录 `POST /api/vision/correct` 写「其实可用」→ 记录 `human_label` 写入、`model_*` 不变、相关 `ask` 标 `resolved_by_correction`。
2. **拒绝后不反复**：对 pending 询问 `respond ignore` → 立即再触发一次不可用事件 → `createAsk` 返回冷却中、不产生新 pending（断言）。

## 6. 完整任务测试与问题归因

`test/manual/week9-task-run.js`：在隔离实例里跑一条完整任务时间线（采集 → 推理不可用 → 主动询问 → 忽略 → 验证冷却 → 再采集可用 → 询问解除），输出**原始 JSON 时间线**，并给出按 `model / device / interaction` 的问题分类清单（空则明确「未发现」）。原始记录存 `docs/week9-task-run-record.json`。

## 7. 期末迁移：选定的交互模块与验证任务

- **迁移模块**：画面不可用 → 主动询问「是否重拍」。
- **验证任务**：给定一段「采集→画面不可用→用户忽略→不再打扰」与「用户确认→重拍→画面可用」两条路径，均需有事件记录与断言。

## 8. 残余风险（不掩盖）

1. 本地指标/模型可能误判：把可用画面判成不可用 → 会弹出**无谓询问**；因此冷却与「忽略」必须可靠，且纠正入口要显眼。
2. 冷却时长是取舍：太短会烦，太长会漏真异常；默认 60 秒，可配置。
3. 语音口令识别可能漏：识别不到时以 UI 按钮为准。
4. 实体按键未新增专用应答键（不烧固件），本轮以 UI + 语音为主。

## 9. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/vision-ask.js` | 新增：询问状态机（createAsk / respond / 冷却 / 去重 / 超时） |
| `server.js` | 新增 `/api/vision/ask*` 路由；`infer` 后接 `createAsk` |
| `public/app.js` `index.html` `style.css` | 主动询问横幅（最高优先级）+ 重拍/不用 + 冷却提示 |
| `config.json` | 新增 visionAsk* 配置（默认开启） |
| `test/vision-ask-test.js`（新） | 状态机与接口：触发/去重/冷却/超时/确认/忽略/纠正解除 |
| `test/vision-ask-ui-test.js`（新） | 前端契约：横幅优先级、两按钮、冷却文案 |
| `test/manual/week9-task-run.js`（新） | 完整任务时间线原始记录 + 问题归因 |
| `docs/week9-*.md` | 完成记录 + 原始记录 + 迁移说明 |

测试纪律：先红后绿；stub 模型不出网；全套持续全绿。
