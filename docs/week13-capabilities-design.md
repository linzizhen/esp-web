# 第 13 周设计规格：连接目标端推理与联网服务

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：第 8 周视觉推理、第 9/12 周询问与偏好、第 10/11 周多源与上下文。日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**哪些功能在设备端运行，哪些依赖网络，断开外网后还能完成什么？**

目标：给出**运行位置清单（device / edge-host / cloud）**与**本地/联网能力表**，并实现：

- 在既有系统里接入**已验证推理**（优先目标端；不可得时用**近端边缘主机**并明确标注，**目标设备验收待补**）；
- **区分联网语言增强 vs 本地基础反馈**，联网不可用时**降级到本地并提示「能力不可用」**；
- **不重建独立平台**：复用既有页面/服务。

## 2. 运行位置清单（能力目录）

| 运行位置 | 能力 |
|---|---|
| **设备端 device**（ESP32-S3-EYE） | 采集 IMU/温度/RSSI/uptime、按键/求助、LED/屏幕、摄像头抓拍、板端时间戳、看门狗/存采阈值 |
| **近端边缘主机 edge-host**（本机，无外网） | 本地图像指标与可用性判定、规则场景粗分类、本地 ASR（Vosk）、本地意图基础反馈、多源状态/上下文/偏好、存储与页面 |
| **联网/云 cloud** | LLM 自然语言增强（glm-4.5-flash）、云端 VLM 场景标签（glm-4v-flash）、云端 ASR（GLM-ASR） |

> 大语言/语音/VLM**不预设能在微控制器运行**（课程明确）；设备端只跑采集/IO/时间等本地逻辑。

## 3. 目标端推理接入（诚实边界）

- 新增 `lib/target-infer.js`：可插拔推理适配器。
  - 若配置 `TARGET_INFER_URL`（教师保底目标端模型/运行接口）→ 走 **target_device**，返回 `kind:'target_device'` 并记录真实目标端推理；
  - 未配置 → 用**近端边缘主机**本地指标+规则推理，返回 `kind:'edge_host'`，**明确标注「近端边缘验证，目标设备验收待补」**；
  - **不以模拟输出替代端侧推理验收**。
- `/api/target-infer` 返回 runner 类型、结果与标注，页面展示。

## 4. 本地 / 联网能力表 & 离线降级

- `lib/capabilities.js` 生成能力表：每项 `{id, name, runsOn, requiresNetwork, available, note, fallback}`。
- **离线模式**（`POST /api/capabilities/mode {offline:true}`）：把 cloud 能力置 `available:false` 并提示「需联网，已降级」；device/edge 保持可用。
- **降级**：
  - NL：联网时 LLM 增强；离线时走**本地规则意图**（基础反馈），响应标 `engine:'local_rules'`；
  - Vision：离线时只给本地可用性/规则场景，云端标签标「不可用」；
  - ASR：离线用本地 Vosk（已有）。

## 5. 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/capabilities` | 能力表 + 当前模式（online/offline）+ 运行位置 |
| POST | `/api/capabilities/mode` | `{offline:bool}` 模拟断网/恢复 |
| POST | `/api/target-infer` | `{shot_id}` → `{runner:'target_device'|'edge_host', label, result, note}` |

## 6. 前端：能力页

新增「能力」页（`data-page=caps`）：
- 三栏：设备端 / 近端边缘主机 / 云端能力清单（徽章：可用/需联网/不可用 + 运行位置）；
- **模拟断网**开关；断网后云端项标红「需联网，已降级」，本地项保持可用；
- 「目标端推理」按钮：对最近一张抓拍跑推理，显示 runner 类型与「目标设备验收待补」提示。

## 7. 当堂验证与测试

- 单元（`test/capabilities-test.js`）：能力分类正确；离线模式 cloud=false、local=true；每项有 runsOn/requiresNetwork。
- 单元（`test/target-infer-test.js`）：无 TARGET_INFER_URL → edge_host 且标注待补；有假目标端 → target_device。
- 接口（`test/capabilities-api-test.js`）：GET 能力表；切离线后云端不可用、本地可用；本地意图降级 `engine=local_rules`；target-infer runner=edge_host。
- 前端契约（`test/capabilities-ui-test.js`）：能力页、断网开关、运行位置、目标端推理按钮、待补提示。

## 8. 备用路径

- 先在已知本地服务定位接口问题；目标设备补验后续安排；**不把模拟输出当端侧推理验收**。

## 9. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/capabilities.js` | 能力目录 + 离线模式 + 降级判定 |
| `lib/target-infer.js` | 目标端/边缘主机推理适配器（可插拔） |
| `lib/local-intents.js` | 离线本地意图基础反馈（规则） |
| `server.js` | `/api/capabilities*`、`/api/target-infer`；NL 离线降级 |
| `public/{app.js,index.html,style.css}` | 「能力」页 |
| 测试 4 套 + `docs/week13-capabilities.md` | 新增 |

先红后绿；隔离实例；全套持续全绿；按 Git Flow 发布 `vX.Y.Z-week13`。
