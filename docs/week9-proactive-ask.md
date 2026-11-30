# 第 9 周：用视觉事件触发一次主动询问

> 对应课程：第 9 周「用视觉事件触发一次主动询问（理论 1 + 实践 3 学时）」
> 设计规格：[week9-proactive-ask-design.md](week9-proactive-ask-design.md)（先设计后实现）
> 完成日期：2026-11-30｜前置：第 8 周视觉反馈（v1.3.0）

## 一、本周问题与答案

**问题：画面无法使用时，系统能否主动询问「是否重拍」，并尊重用户选择？**

答案：能。把第 8 周的视觉结果接成事件——当判定「画面不可用/可疑」时，系统**主动**弹出一次询问（重拍 / 不用），并且：

- **只问一次、不反复打扰**：同一 `inference_id` 去重；用户「不用」或超时后有冷却（默认 60 秒），冷却内不再问。
- **尊重选择**：确认 → 重拍；忽略 → 冷却；超时 → 视同忽略但**不**记为「用户拒绝」。
- **误判可纠正**：用户可标记「其实可用」，直接解除该次询问。
- **看得见运行位置**：采集=板端；可用性指标=本机 python；场景模型=云端（默认关）；询问=本机服务端 + 浏览器。

## 二、需求逐条落地

| 课程要求 | 落地 | 证据 |
|---|---|---|
| 事件触发、反馈优先级、主动询问条件 | 触发集 `usability∈{blocked,overexposed,blurred}` 或 `outcome=low_score`；横幅为**最高优先级**（`role=alert`、位于摄像头卡之前） | `lib/vision-ask.js shouldAsk`；`index.html#askBanner` |
| 将视觉结果接入原有任务状态 | `ask` 绑定 `inference_id / shot_id`；确认→走第 7 周 `shot` 产生新采集；纠正→复用第 8 周 `correct` 解除 | 接口集成测试 |
| 确认 / 忽略 / 冷却 | 状态机 `pending→confirmed/ignored/timeout`；忽略/超时进入冷却 | `vision-ask` 单测 29 项 |
| 语音 / 视觉 / 实体 协同 | UI 两按钮 + 语音口令（重拍 / 不用）+ 复用现有实体键（不新增固件） | `/api/vision/ask/voice`；前端 `visionAskByVoice` |
| 首轮完整任务测试 + 问题归因 | `test/manual/week9-task-run.js` 输出时间线，按 model/device/interaction 归类 | [week9-task-run-record.json](week9-task-run-record.json)（三类均无问题） |
| 当堂验证①：误判能纠正 | `correct` 后 `ask_resolved=true`，询问解除 | 接口测试断言 |
| 当堂验证②：拒绝后不反复打扰 | 忽略后冷却内新的不可用 → `ask_reason=cooldown`、不产生新询问 | 接口测试断言 |
| 演示说明运行位置 | 页面提示 + 本文第一节 | `week9-task-run-record.json` 的 `run_location` |
| 备用路径：按接口替代定位、缺项补验 | 采集/推理/询问均为独立接口，可单点替换；实体应答键列为缺项 | 本文第五节 |
| 迁移：期末交互模块 + 验证任务 | 选定「画面不可用→主动询问重拍」；两条路径验证 | 本文第六节 |

## 三、接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/vision/ask` | 当前 pending 询问 + 冷却状态 |
| POST | `/api/vision/ask/respond` | `{ask_id, decision: confirm|ignore, via: ui|voice|button}` |
| POST | `/api/vision/ask/voice` | `{text}`：命中「重拍/不用」等关键词即应答 pending |
| GET | `/api/vision/asks` | 最近询问记录（ignored/confirmed/timeout/resolved_by_correction） |

`/api/vision/infer` 会在返回体附带 `ask`（若产生/沿用）与 `cooldown`。

## 四、配置与默认

```json
{ "visionAskEnabled": true, "visionAskCooldownMs": 60000, "visionAskTimeoutMs": 30000 }
```
默认开启（纯本地交互，不上传任何数据）。环境变量 `VISION_ASK_ENABLED / VISION_ASK_COOLDOWN_MS / VISION_ASK_TIMEOUT_MS` 可覆盖。

## 五、残余风险与缺项（不掩盖）

1. **误判会带来无谓询问**：本地指标/模型把可用画面判成不可用时会弹询问；因此冷却与「不用」必须可靠，纠正入口要显眼。
2. **语音口令可能漏识别**：识别不到时以 UI 按钮为准（页面已保留按钮）。
3. **实体应答键**：2026-11-30 已新增——固件「非求助键短按」发送 `answer_ask` 事件，服务端应答当前主动询问；固件已烧录，**并已真机复验通过**（`device_answer detail=responded`，对应 ask `state=confirmed via=device`）。
4. 冷却时长是取舍：太短会烦，太长会漏真异常；默认 60 秒，可配置。

## 六、期末迁移：交互模块与验证任务

- **迁移模块**：画面不可用 → 主动询问「是否重拍」。
- **验证任务**：① 采集不可用→忽略→冷却内不再打扰；② 采集不可用→确认→重拍→得到新采集。两条路径均需事件记录与断言（见 `week9-task-run-record.json` 与 `test/vision-ask-api-test.js`）。

## 七、测试与文件

- 新增测试：`test/vision-ask-test.js`（状态机 31）、`test/vision-ask-api-test.js`（接口 21，隔离实例）、`test/vision-ask-ui-test.js`（前端契约 19）。
- 全套：**46 个测试文件 / 1366 项断言全通过**（数字以实跑为准）。
- 新增/改动：`lib/vision-ask.js`、`server.js`（4 个 `/api/vision/ask*` 路由 + 推理后触发 + 纠正解除）、`public/{app.js,index.html,style.css}`（询问横幅 + 语音应答）、`config.json`（visionAsk*）、`test/manual/week9-task-run.js`、`docs/week9-task-run-record.json`。
