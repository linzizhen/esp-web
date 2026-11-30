# 第 13 周：连接目标端推理与联网服务

> 对应课程：第 13 周「连接目标端推理与联网服务（理论 2 + 实践 2 学时）」
> 设计规格：[week13-capabilities-design.md](week13-capabilities-design.md)
> 完成日期：2026-11-30

## 一、本周问题与答案

**问题：哪些功能在设备端运行，哪些依赖网络，断开外网后还能完成什么？**

答案：给出**运行位置清单**与**本地/联网能力表**，并在离线时**降级到本地**、对不可用能力**明确提示**；目标端推理可插拔，未配置时用近端边缘主机并标注「目标设备验收待补」。

## 二、运行位置清单（能力目录 `/api/capabilities`）

| 运行位置 | 能力 |
|---|---|
| **设备端 device** | IMU/温度/RSSI 采集、按键/求助、LED/屏幕、摄像头抓拍、板端时间戳/看门狗 |
| **近端边缘主机 edge-host** | 本地图像指标与可用性、规则场景、本地 ASR（Vosk）、本地意图基础反馈、多源状态/上下文/偏好 |
| **联网/云 cloud** | LLM 自然语言增强（glm-4.5-flash）、云端 VLM 场景标签（glm-4v-flash）、云端 ASR（GLM-ASR） |

## 三、本地 / 联网能力表 + 离线降级

| 场景 | 在线 | 断开外网 |
|---|---|---|
| 采集/按键/LED/抓拍（device） | ✅ | ✅ 仍运行 |
| 本地指标/规则场景/本地 ASR/本地意图/上下文/偏好（edge-host） | ✅ | ✅ 仍运行 |
| LLM 语言增强（cloud） | ✅ | ❌ 不可用 → 降级 `local_rules` |
| 云端 VLM 标签（cloud） | ✅ | ❌ 不可用 → 用本地指标/规则 |
| 云端 ASR（cloud） | ✅ | ❌ 不可用 → 用本地 Vosk |

- `POST /api/capabilities/mode {offline:true}` 模拟断网：cloud 项标「需联网，已降级」，device/edge 保持可用。
- **真实可达性探测（2026-11-30 增补）**：`networkProbeEnabled` 开启后，`/api/capabilities` 会实际探测云端端点（`networkProbeUrl`，1.5s 超时，10s 缓存）；不可达时 cloud 项标「当前不可达，已降级」。`config.local.json` 已开启（探测 `open.bigmodel.cn`）。
- 离线时 `/api/nl` 走**本地规则基础反馈**（`engine:'local_rules'`），不依赖 LLM。

## 四、目标端推理接入记录（诚实边界）

- `lib/target-infer.js` 可插拔：配 `TARGET_INFER_URL` → `kind='target_device'`（真实目标端推理）；未配 → **近端边缘主机** `kind='edge_host'`，标注「目标设备验收待补」。
- **本次记录**：当前无教师保底目标端模型，`TARGET_INFER_URL` 未配置 → `/api/target-infer` 返回 `runner='edge_host'`、`usability/usability_reason` + **「近端边缘验证，目标设备验收待补」**。
- **不以模拟输出替代端侧推理验收**；真实目标端推理需接入教师运行接口后复验。

## 五、当堂验证

| 验证项 | 结果 |
|---|---|
| 关闭外网后指定本地推理与反馈仍运行 | 离线模式下 device/edge 能力 available=true；NL 走 local_rules 并成功返回本地反馈 |
| 仅电脑推理时标为近端边缘验证 | `/api/target-infer` runner=edge_host，note 含「目标设备验收待补」 |

## 六、接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/capabilities` | 能力表 + 模式 + 三分组 |
| POST | `/api/capabilities/mode` | `{offline}` 模拟断网/恢复 |
| POST | `/api/target-infer` | `{shot_id?}` → `{runner,label,usability?,note}` |

## 七、前端

新增「能力」页：三栏运行位置清单、模拟断网开关、目标端推理按钮（显示 runner 与待补提示）。

## 八、测试与文件

- 新增测试：`capabilities-test.js`（14）、`target-infer-test.js`（7）、`capabilities-api-test.js`（16）、`capabilities-ui-test.js`（19）。
- 全套：**59 个测试文件 / 1605 项断言全通过**（实跑）。
- 新增/改动：`lib/capabilities.js`、`lib/target-infer.js`、`lib/local-intents.js`、`server.js`（`/api/capabilities*`、`/api/target-infer`、NL 离线降级）、`public/{app.js,index.html,style.css}`。

## 九、迁移：个人项目中必须本地可用的交互

- 迁移模块：**离线本地基础反馈 + 能力不可用提示**。
- 示例：个人项目里「温度查询 / 状态查询」必须**本地可用**（不依赖云）；云端 LLM 仅作增强，断开时降级并提示。

## 十、2026-11-30 补验（遗留项处理）

- **真实网络探测已启用**：`config.json` `networkProbeEnabled=true`，`/api/capabilities` 返回 `probed=true / cloudReachable=true / cloudAvail=3`（探测 `open.bigmodel.cn`）。
- **capture_end_ms 补齐（第 6 周）**：固件上报 `capture_end_ms/sent_ms/boot_id`，服务端 `/api/voice/state` 实测 `capture_end_ms=31477、sent_ms=31490、boot_id=bt-005eee5c`。字段缺口闭合；统计口径升级（前端按该字段聚合）列为后续小项。
- **实体应答键（第 9 周）**：固件「非求助键短按」发送 `event:answer_ask`，服务端应答当前主动询问；固件已烧录，**真机复验通过**（`device_answer detail=responded`，ask `state=confirmed via=device`）。
- 固件构建/烧录：ESP-IDF v5.4.4，`idf.py build` 成功、`idf.py -p COM4 flash` 成功（hash 校验通过）。
- 测试：**59 个测试文件 / 1605 项断言全绿**。

## 十一、残余（不掩盖）

1. 目标端真实推理需教师提供的运行接口（`TARGET_INFER_URL`）才能验收；当前仅近端边缘验证。
2. 无 VPS/服务器，联网部署项照旧待补。
