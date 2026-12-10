# 第 18 周：现场验收与联合复盘

> 对应课程：第 18 周「现场验收与联合复盘（理论 0 + 实践 4 学时）」
> 验收日期：2026-12-10　版本：`v1.7.0-week17`（`develop = master`）

## 一、本周问题与答案

**问题：能否用一个正常任务和一个失败任务，说明原型真正具备的能力？**

答案：可以。下面按「运行结果」记录两个任务，并逐项核对真实模型、实体操作、运行位置、数据来源与版本；
**未完成的能力单独列出**（只有模拟/回放的地方不认定为实物或模型能力）。

## 二、验收核对的基线（实测）

| 项 | 实测值 |
|---|---|
| 运行位置 | 本机服务 `http://127.0.0.1:8080`（Windows，Node v24） |
| 设备 | ESP32-S3-EYE，`connected=true`、`transport=serial`、COM4 @115200 |
| 数据来源 | 真实板端上报（`seq` 递增，如 21655 → 25630） |
| 版本 | Git `v1.7.0-week17`；页面 `app.js v59` / `style.css v23` |
| 模型 | NL：glm-4.5-flash（云）；视觉：glm-4v-flash（云）；ASR：本机 Vosk（首选） |
| 固件 | 2026-11-30 构建并烧录（含 capture_end_ms / 实体应答键 / ack 双通道） |

## 三、任务一（正常任务）：实时传感 + 多源状态 + 交互上下文

| 步骤 | 实测结果 |
|---|---|
| 读实时状态 `GET /api/state` | `connected=true`，`temp_c=47.8`，`rssi=-33`，`acc_x_g=-0.3162`，`seq=25630` |
| 多源 `GET /api/sources` | motion=success、network=success（年龄约 0.7 s）、position=not_attempted（无 GNSS） |
| 上下文 `GET /api/context` | 规则 `ctx-rules-v1`：motion=still、network=online、position=missing、camera=ok；待确认 1 条（位置） |
| 语音状态 `GET /api/voice/state` | `stage=silent`，ASR 引擎本机 Vosk |

**结论**：实时链路、多源状态、上下文解释在真实设备上正常。

## 四、任务二（失败任务 + 异常恢复抽测）

| 用例 | 实测结果 | 判定 |
|---|---|---|
| 视觉推理：不存在的抓拍 `POST /api/vision/infer {shot_id:"nonexistent"}` | `404 {"ok":false,"error":"shot_not_found"}` | ✅ 明确报错，不伪造结果 |
| 第 15 周异常序列（重复帧/重复 help/取消迟到/服务不可用/过期命令/取消命令/乱序观测） | 8 例全通过（`docs/week15-anomaly-record.json`） | ✅ 可定位到具体环节 |
| 第 10 周陈旧位置 | 注入旧观测 → `position=stale` 且标「不是当前位置」 | ✅ 旧数据不冒充当前 |
| 第 14 周断网补传 | 断网 acked=0 → 恢复 acked 且 backfill=true | ✅ |

## 五、真实模型 / 实体操作 / 运行位置 / 数据来源 核对

| 维度 | 结论 |
|---|---|
| 真实模型 | ✅ NL 与 VLM 均调用真实云端模型（第 8 周实测过 glm-4v-flash 返回标签与分数） |
| 实体操作 | ✅ 实体应答键已真机复验（第 13 周：`device_answer responded`）；⚠ 板子无扬声器，播报只在浏览器 |
| 运行位置 | ✅ 设备端采集 / 近端边缘主机推理与页面 / 云端语言与视觉增强 |
| 数据来源 | ✅ 全部来自真实板端；测试实例与回放数据均标注清楚 |
| 版本 | ✅ 标签 + 文档 + 每页周次记录（`docs/PROGRESS.md`） |

## 六、未完成能力（明确列出，不认定达成）

| 能力 | 状态 | 原因 |
|---|---|---|
| VPS/服务器部署 | ❌ 未做 | 未分配服务器（本机作服务器） |
| 板端纯 WiFi 脱离 USB 证据 | ❌ 未取得 | 需拔 USB 或独立电源 |
| 真机音频验收（听/说） | ❌ 未做 | 本机与板端无麦克风/扬声器 |
| 目标端（微控制器）真实推理 | ❌ 未做 | 无教师保底目标端模型；当前为近端边缘验证 |
| 4G 双链路切换 | ❌ 未做 | 无双链路设备（不宣称通过） |
| 真人同伴测试（第 16 周） | ❌ 未开展 | 无受试者，不补造数据 |
| 云 ASR（GLM-ASR） | ❌ 不可用 | 账号缺资源包（用本机 Vosk 代替） |

## 七、联合复盘

- **做得好的地方**：每周都有设计→TDD→实测→文档→Git Flow 发布；异常与缺项都写进文档而不是掩盖；
  真机缺口（capture_end_ms、实体应答键、ack 双通道）在条件具备时补齐并复验。
- **需要继续深化的模型问题**：视觉模型分数未校准、多次结果波动（第 8 周已记录）；小模型对模糊画面的标签不稳定。
- **上下文问题**：位置源无真实设备，只有回放；真实 GNSS 接入后需重新校准时间窗。
- **系统问题**：`server.js` 仍是单文件（5600+ 行），可拆分；VPS 与双链路环境缺失，联网相关能力只能本机验证。

## 八、归档索引

| 类别 | 位置 |
|---|---|
| 可运行原型 | `server.js` + `public/`（`npm start`） |
| 源码与版本说明 | 本仓库；`docs/PROGRESS.md` 逐周记录；`docs/git-flow.md` 分支与周次规范 |
| 合并测试报告 | `docs/course-weeks-review.md`（15 周核对）+ `docs/simulation-server-test-report.md` |
| 个人迁移与贡献索引 | `docs/week17-migration.md`、`examples/personal-migration/` |
| 真实问题清单 | 本文第六节 + `docs/code-issues-review.md` |

## 九、下一学期可继续使用的接口与问题清单

- 接口：来源状态机（`lib/source-status.js`）、上下文引擎（`lib/context-engine.js`）、离线队列（`lib/outbox.js`）、偏好（`lib/preferences.js`）。
- 问题：模型分数校准、位置设备接入、服务器与双链路环境、`server.js` 拆分、真人可用性测试。
