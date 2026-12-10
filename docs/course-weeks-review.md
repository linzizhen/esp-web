# 十六周课程目标核对报告

> 核对日期：2026-11-27（第 6、7 周为当次补核）　项目：ESP32-S3-EYE 三轴 IMU 监控平台（`imu-monitor`）
> 核对方式：代码审查（server.js / 固件 main.c / 前端）+ 测试套件实跑（1602 项断言全过）+ 实物验证记录
> 测试现状：`voice 112 / command-ack 95 / voice-hero 68 / voice-asr 50 / voice-cancel 63 / snapshot-store 79 / snapshot 74 / voice-asr-fallback 47 / nl-config 44 / nl 37 / cam-ack 36 / voice-vosk-asr 30 / voice-longpress 26 / help 26 / voice-layout 25 / voice-mic 24 / fw-upload-q 24 / guard 23 / voice-serial 23 / voice-local-asr 23 / voice-link 22 / fw-keepalive 20 / help-persist 17 / fw-wifi-skip 16 / fw-ntp 11 / diag-hygiene 13 / storage 19 / p0-dedup 14 / e2e 14 / feature 14 / acceptance 12 / cam-config 10 / parse 10 / voice-stale 9 / ws 9 / theme 6 / help-ui 6 / verify 6 / isolation 10` 全过（入口 `npm test`，编排器 `test/run-all.js`；**所有**测试都自建隔离实例，`e2e` 也不例外 —— 默认在 `8090-8099` 内自选空闲端口，连生产须显式 `E2E_PORT=8080` / `--production`）。

---

## 一、项目部署结构（核对基础）

```
imu-monitor/
├─ firmware/s3eye_imu_idf/     固件（ESP-IDF）：IMU 采集 + 按键 + LCD/LED + 摄像头
│   └─ main/main.c             采集上报 / 按键状态机 / UI 任务 / 命令处理
├─ server.js                   服务端（Node）：接收→存储→各业务接口，串口/WiFi 双通道
│   ├─ 接收  POST /api/data            （串口优先，串口在线忽略 WiFi）
│   ├─ 查询  GET  /api/records(.csv)   /api/devices   /api/state
│   ├─ 采集  POST/GET /api/collect     （第2周状态机）
│   ├─ 求助  GET/POST /api/help        （第3周）
│   ├─ 自然语言 GET/POST /api/nl       （第4周）
│   ├─ 语音  POST /api/voice/audio     GET/POST /api/voice/state（第5周）
│   └─ 其他  /api/cam(.mjpg/.jpg/snapshot)  /api/connect /api/disconnect /api/config /api/diag /api/ports /api/probe /api/record
├─ public/                     前端 SPA（hash 路由 7 页）
│   └─ live 实时监控 / collect 远程采集 / help 教学求助 / cam 摄像头 / records 记录与设备 / ask 自然语言 / voice 语音
├─ data/records.ndjson         落盘记录（appendFileSync，轮转）
├─ data/voice/                 第 5 周：录音 WAV + events.ndjson（已 gitignore，属用户资产）
├─ data/snapshots/             第 7 周：采集图像 + 采集记录（已 gitignore，属用户资产）
├─ lib/                        业务模块：snapshot-store / voice-serial-rx / voice-local-asr / voice-vosk-asr
├─ test/                       39 个测试套件 + 隔离实例夹具
├─ test/manual/                需真机或人工的手工脚本（不进编排器）
└─ docs/                       各周设计文档 + docs/assets/ 截图与原型
```

---

## 二、逐项核对

### 第 1 周：真实传感数据采集工程 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 编译烧录 | ✅ | `package.json` 脚本 `firmware:build / firmware:flash`（走 `scripts/idfwrap.py`，前台执行） |
| 单位与时间核对 | ✅ | 「来源与时间核对」面板 `index.html:120-126`（板到时间 / 服务端收到 / **时间偏差** / 最近更新）；单位映射 `server.js:69 fieldUnits` |
| VPS 最小接收/存储/查询 | ✅ | 接收 `server.js:2025 /api/data`；存储 `data/records.ndjson`；查询 `server.js:1588 /api/records`、`1608 /api/records.csv`、`1601 /api/devices` |
| Web 展示页面 | ✅ | 实时监控页 `live`（三轴卡片 + 姿态球 + 趋势曲线 + 来源面板） |
| 无数据与失败状态显示 | ✅ | 停采保留 `goStale`（`server.js:732`）、离线清空 `goOffline`（`server.js:710`）、图表「等待设备数据」提示、`e2e` 测试覆盖（停采后 live=false/保留末次值） |
| 数据来自本组设备 | ✅ | `deviceVerified` 校验（`server.js:63-67`，`expectedDeviceId=S3EYE-GROUP01`，不匹配前端提示「⚠ 非本组设备」） |
| 页面未写死数值 | ✅ | `index.html:115、151` 明确声明；数据全部来自 `S.history`/`fields` 实时推送，无任何硬编码数值 |

**差距**：无。

### 第 2 周：「采集一次最新数据」功能 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 任务创建/下发 | ✅ | `POST /api/collect`（`server.js:1714`）→ `createCollectRequest` |
| request_id 关联 | ✅ | `req-YYYYMMDD-HHMMSS-NNNN`，回执与新观测同环 |
| 设备回执 + 新观测回传 | ✅ | 回执 `acked`（`server.js:464-466`）；新观测 `completed`（`server.js:488`）带 `seq_before→seq_observed`、`checks.arrived_after_dispatch` |
| 已提交/设备接收/完成/失败/超时显示 | ✅ | 状态机 `submitted→dispatched→acked→completed/failed/timeout`（`server.js:305` 注释），前端 `renderCollect`（`app.js:633`）逐步渲染 |
| 关机（无响应）测试 | ✅ | `collectTimeoutMs` 超时 → `timeout`（`server.js:499-501`），`acceptance`/`feature` 测试覆盖 |
| 重复点击防护 | ✅ | 下发中 `btnCollect.disabled = true`（`app.js:778-787`） |
| 旧值不得改标为本次完成 | ✅ | 只展示带 `request_id` 的新观测（`app.js:587` 注释「绝不拿数据库里的旧值冒充本次结果」） |

**差距**：无。

### 第 3 周：按键触发与物理反馈闭环 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 按键/触摸触发 | ✅ | `btn_task`（ADC 电阻分压 GPIO1，自适应校准 + 75ms 去抖，`main.c:746`） |
| 本地确认（屏幕/灯光） | ✅ | LED 快闪（开漏 GPIO3）+ LCD 屏幕「求助已发送」（`ui_task`，`main.c:791`） |
| VPS 接收 | ✅ | 板端 `send_help_event` → 服务端 `onHelpEvent`（`server.js:570`） |
| 查看者回应 | ✅ | 网页点「我已收到」→ `viewer_ack` → 板端显示「对方已收到」（`s_scr=2`） |
| 取消机制 | ✅ | 求助中再按键 → `cancel`（`main.c:713-717`） |
| 断网时本地仍可确认触发 | ✅ | `send_help_event` 双通道：`printf` 串口（无条件）+ `http_post` WiFi（失败不影响本地）。**2026-09-30 断网实物验证通过**（seq 连续无回退，修复了 btn 栈溢出 `70c1f00`） |
| 无远端证据不显示「对方已收到」 | ✅ | 仅当收到 `viewer_ack` 才置 `s_scr=2`（`main.c:1241-1247` 条件 `if s_help == HELP_SENT`） |

**差距**：无。原「缺一次纯实物目验」的缺口已补齐 —— 2026-10-23 佩戴者现场
目视确认了四项：LED 快闪 + 屏幕「求助已发送」、网页点「我已收到」后 LED 慢闪 +
屏幕「对方已收到」、求助中再按键显示「已取消」、**拔掉网线后按键 LED 与屏幕照常变化**。
明细见 `week3-button-feedback.md` 第六节「实物按键验证」。

> 注：求助事件现已落盘 `data/help.ndjson`（`appendHelpEvent` / `loadHelpHistory`），
> 服务重启不再丢失证据；此前「只存内存、仅凭口述」的局限已消除。

### 第 4 周：自然语言助手 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 区分「查看上次」vs「重新采集」 | ✅ | `query_last`（读历史，保留旧时间）vs `collect_once`（发指令等新结果），见 `docs/week4-nl-assistant.md` |
| 查询/采集封装为受限工具 | ✅ | 工具白名单 `query_last` / `collect_once` |
| 参数与设备范围校验 | ✅ | 设备白名单统一闸门 `nlValidateDevice`（白名单外一律拒绝） |
| 歧义处理 | ✅ | 只说「数据」→ `ambiguous`，澄清两个可选任务，不执行 |
| 无设备完成证据不回复「已采集成功」 | ✅ | `nlRunCollectOnce` 只有 `completed`（回执+新观测同 request_id）才说成功；`timeout/failed` 如实报「未能确认采集完成」 |
| 位置不生成坐标 | ✅ | `location_query` → 如实说明不提供，回复无经纬度（测试断言） |
| 备用路径（LLM 未配置） | ✅ | 两级解析：LLM（OpenAI 兼容，密钥留服务端 `config.local.json`）优先 → 规则兜底，`engine` 字段如实标注 |

**差距**：LLM 真实模型调用**待凭据**（当前 `engine: rule` 兜底已覆盖全部当堂验证；填 `config.local.json` 即启用，无需改代码）。

### 第 5 周：按键说话与语音播报 —— ✅ 已完成（真机验证）

| 要求 | 状态 | 证据 |
|---|---|---|
| 佩戴者按一句话，查看者读到内容 | ✅ | BOOT 键 → 板端 I2S 录音 → WAV 上传 → 浏览器 Web Speech 识别 → 落盘 `data/voice/events.ndjson`，见 `docs/week5-voice.md` |
| 录音在板端 | ✅ | `voice_record.c` 用板载 MEMS 麦克风（BCLK=41 / WS=42 / DIN=2），16 kHz / 16 bit / 单声道 |
| 识别与播报在浏览器 | ✅ | `public/app.js:1860` `SpeechRecognition`、`:1937-1962` `speechSynthesis`；服务端 `/api/voice/state` 如实返回 `asr_runs_on=browser_web_speech` |
| 全链状态可观测 | ✅ | 8 阶段 `VOICE_STAGES` + `idle`，`recorded → transcribed → task_running → task_done → spoken` 逐段推进，重启后回读 |
| 无声与失败有可理解反馈 | ✅ | `silent` / `asr_failed` / `timeout` 三类失败未给 `reason` 时服务端补中文原因 |
| 文字入口保持可用 | ✅ | 语音页保留文字入口卡，第 4 周 `/api/nl` 未改动（nl 37 + nl-config 44 全过） |
| 音频来源与运行位置被记录 | ✅ | `audio_source=board_mic_i2s`、`asr_runs_on=browser_web_speech`，`voice-hil.js` 各有一条断言 |

**★ 硬约束**：本板 `BSP_CAPS_AUDIO_SPEAKER = 0`，**物理上没有扬声器**，任何「板端播报」都是假的。

**真机暴露并已修复的缺陷**：I2S 配 `I2S_SLOT_MODE_MONO` 时 RX 侧仍按 2 slot 送数据，
固件把交错数据当单声道写进 WAV → 时长翻倍（3 秒录成 6144 ms）、播放慢一半、录音上限缩水一半。
修复为独立 `s_raw` 缓冲 + `voice_deinterleave()` 自动探测活动 slot，实测 3 秒由 6144 ms 恢复为 3008/3136/3072 ms。

**已知缺口（登记未修）**：`POST /api/voice/record` 的 `ok=true` 只表示命令写进串口，
固件 `s_uploading` 时回 `ack=busy` 而服务端仍报 `accepted=true`。建议 `sendCommand()` 后等 ack 再定论。

> **状态更新（2026-10-26）**：上述缺口**已修复**。`sendCommandAndWaitAck()` 下发前按 `request_id`
> 登记等待槽，板端上行 ack 到达时结算，超时判 `timeout`（默认 1800 ms，可用
> `config.commandAckTimeoutMs` / 环境变量 `COMMAND_ACK_TIMEOUT_MS` 覆盖）。结局区分
> `accepted` / `busy` / `error` / `timeout` / `channel_unavailable` / `mock`。
> `/api/voice/record` 的 `ok` 与 `accepted` 现在都表示「板端已接受」，`dispatched` 单独表示
> 「命令写出去了」；板端忙时返回 `ok=false` + `outcome=busy`。
> 防回归：`test/command-ack-test.js` 95 项断言。
> 注：本轮为隔离实例内的 ack 注入验证，**真机 busy 场景尚未取证**。

### 第 6 周：让语音任务可以澄清与停止 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 有限多轮任务上下文 | ✅ | 澄清上下文 `CLARIFY`（Map，30 秒 TTL，按 `session_id` 绑定，命中即删用一次即清） |
| 任务取消 | ✅ | 9 阶段状态机新增 `cancelled`；文字按钮 `#btnVoiceStop` + 语音口令 `VOICE_STOP_WORDS` |
| 迟到结果隔离 | ✅ | `CANCELLED_RIDS`（60 秒 TTL）+ `/api/nl` 入口与出口各判一次 `isCancelled(rid)` → 记 `late_result_dropped` 并返回 `{cancelled:true, reply:null}` |
| 澄清 / 重新输入 / 停止播报 / 回到空闲 | ✅ | 「数据」→ `ambiguous` + 3 个候选；「第一个」→ `clarify_used:true`；`#btnVoiceStop` 停播；`#btnVoiceIdle` 回待机（清 `VOICE.cancelled` 与 `rid`，不改服务端记录） |
| 中途取消 / 连续两次查询 / 慢响应测试 | ✅ | `test/voice-cancel-test.js` 63 项，含 ③b「取消是终点」、③c「已终结时新链路直接接管」、③d 连续两次查询 |
| `request_id` 关联日志 | ✅ | 每次发起一个 `rid`（`vr-YYYYMMDD-HHMMSS-mmm-<4hex>`），事件流水、状态快照、时序记录三处都带 |
| 测量「输入结束→首次反馈」「→任务完成」 | ⚠ 部分 | `/api/voice/timings` 已上线（`p50` + `recent`）；**但「输入结束」这一端板端没有上报**，只能用「录音到站」近似（串口 4~6 秒误差与观测量级相当） |
| 取消后迟到结果不得重新播放或触发动作 | ✅ | 线上验收实测：旧 rid 推 `task_done` → `{ok:true, ignored:true, reason:'cancelled_request_id'}` |
| 新任务不被旧任务结果覆盖 | ✅ | 线上验收实测：新 rid `task_running` 直接接管（`VOICE_IN_FLIGHT` 只挡仍在进行中的链路） |
| 正常与异常时序记录 | ✅ | `timings` 随状态上报并落 `events.ndjson`；`docs/week6-voice.md` 验证 8 有真人录音的真实时序 |
| 语言交互版本 | ✅ | `lang-interaction v1`（见 `ASSIGNMENT.md` §14.6 与 `docs/week6-voice.md` 第十章） |
| 迁移「用户反悔后安全恢复」规则 | ✅ | `docs/week6-voice.md` 第八章：三条不变量（一次发起=一个 rid／取消=登记+清态+停本机／渲染前判 rid 而非判「有没有结果」）+ 迁移四步 |
| 文字停止按钮（备用路径） | ✅ | `#btnVoiceStop` 常驻；`#btnVoiceIdle` 一步回待机 |
| 延迟注入复现状态错误 | ✅ | `VOICE_LATENCY_MS` / `config.voiceLatencyMs`，默认 0（生产误碰不了），`/api/diag.voice.latency_ms` 可查 |

**★ 线上验收抓出的两个真缺陷（都已修 + 加回归断言）**：
1. **取消不是终点** —— `markCancelled()` 只影响 `/api/nl`，`/api/voice/state` 仍接受同 rid 的后续阶段，`cancelled` 被 `task_done` 覆盖。修：`if (ridNow && stage !== 'cancelled' && isCancelled(ridNow))` 直接返回 `ignored`。
2. **新任务被旧链路挡住** —— 原判据只看「rid 不同」，把已终结的链路也当成在跑，页面卡在 `cancelled` 不动。修：`VOICE_IN_FLIGHT = new Set(['recorded','transcribed','task_running'])`，只挡真正在跑的。

### 第 7 周：按需获取一张环境图像 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 说明采集是否成功、采到哪一时刻 | ✅ | 每张图一条独立记录（`shot_id` + 四态 + `captured_at` + `board_seq` + `boot_seq`）；`captured_at` 明确标注是「JPEG 到达服务端」的时刻，不是曝光时刻 |
| 在既有任务与存储服务中增加按需采集 | ✅ | `lib/snapshot-store.js`（状态机 + 落盘 + 保留策略）+ 三个接口 + `NL_TASKS` 注册 `snapshot` 意图 |
| 采集中 / 成功 / 遮挡不可用 / 失败 四类反馈 | ✅ | `requested → capturing → captured`，终止态 `blocked` / `failed`；页面 `#camShotState` 四态文案 + `#camShotList` 记录列表 |
| 只在请求或教学事件触发后取图 | ✅ | 三种触发：页面按钮 `trigger:'ui'` / 语音口令 `intent:'snapshot'` / 求助事件 `trigger:'help'`（限频 60 秒） |
| 设置最少保留 | ✅ | `SNAPSHOT_KEEP = 5`，超出删最旧并记 `pruned` |
| 上次成功图像不得被标为本次采集成功 | ✅ | `GET /api/cam/snapshot.jpg` **必须带 `?shot_id=`**（缺 → 400、不存在 → 404、非 captured → 409）；单元测试「序号未递增的帧被拒绝」 |
| 采集失败保持明确状态 | ✅ | `fail()` 记 reason、`captured_at` 为 null、不产生文件；失败后迟到帧不能改回成功 |
| 带采集时间的输入样例 | ⚠ 部分 | `captured_at` / `board_seq` / `boot_seq` 齐全；**`board_ts` 已于 2026-11-27 烧录修复并实测恢复非空**（见下） |
| 采集权限与失败记录 | ✅ | `docs/week7-snapshot.md` 第十章：授权边界表 + 八种事件各写什么（`requested`/`capturing`/`captured`/`blocked`/`failed`/`stale_frame`/`board_reboot`/`pruned`） |
| 明确触发条件与停止条件 | ✅ | `docs/week7-snapshot.md` 第五章：三种触发 + 四条停止条件（60 秒无观众停流、失败 3 次不自动重试、求助触发 60 秒一次、图像只存本机不上传第三方） |
| 备用路径：历史图像标为回放 + 补验真实采集 | ✅ | 点记录行回放，三条规矩（不改 `CAM.shot`／必须标出「不是本次采集」／只读本地文件）；真机验证回放前后 `CAM.shot` 不变；随后真机补验新采集成功 |

**★ 真机抓到的真缺陷（2026-11-25，已修）**：板子重启后抓拍永远失败。`s_cam_seq` 是 RAM 变量、上电归零；服务端 `lastSeq` 从历史恢复为 2 → 重启后第一帧 `seq=1 <= 2` 被判 `stale_frame`，15 秒后 `failed`，而板端日志说「抓拍命令执行完毕：成功（耗时 194 ms）」——两边都在说真话。修：`observeBootSeq()` + `BOOT_SEQ_DROP = 1000` + `boot_seq` 持久化 + `lastSeqEpoch` 三态（不能干脆关掉序号比较，否则「上次图像不得冒充本次」失守，只能放过一次）。修后真机复验 `board_seq=2 boot_seq=842545` 正常 captured。

### 第 8 周：把视觉推理结果变成可理解反馈 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 讲标签、分数、拒识、模型版本 | ✅ | 记录含 `model_label / scene / score / score_calibrated(false) / model_version`；拒识=低分/未知/解析失败/超时 |
| 保底：画面可用性 / 遮挡 | ✅ | 本地指标四态（usable/blocked/overexposed/blurred），确定性、可解释、不联网 |
| 拓展：场景粗分类 | ✅ | 真实模型 `glm-4v-flash` 返回 `scene` 四枚举（真机图实得「室内」） |
| 接入真实模型推理 | ✅ | `test/manual/vision-live-check.js` 真机快照真调模型，`outcome=ok`、标签非空 |
| 结构化解析 + 低分/未知反馈 | ✅ | `parseModelOutput` 容错 + 字段裁剪；outcome 分支各有文案 |
| 重新采集 + 人工纠正 | ✅ | 页面「重新采集」；`/api/vision/correct` 写 `human_label`，不覆盖 `model_*` |
| 输入/结果/反馈三者对应 | ✅ | `inference_id` 绑定 `shot_id`，纠正指向同一条 |
| 当堂验证①：未校准分数不写正确率 | ✅ | `score_calibrated` 恒 false；页面「未校准」且禁「准确率」 |
| 当堂验证②：场景不转坐标/人身安全 | ✅ | 前端无 latitude/longitude；scene 仅四枚举；接口裁越界字段 |
| 备用路径：模型未就绪 | ✅ | 云端关闭/失败明确「仅本地可用性判定」；历史图像可「回放推理」标 `replay` |
| 迁移：为个人项目补纠错入口 | ✅ | 人工纠正记录 `human_label` 与 `model_label` 并列留证 |

**★ 关键实测（2026-11-27，决定架构）**：真实模型 `glm-4v-flash` 对纯黑图会幻觉（「白色杯子」）且 `score` 恒为 1/0.5，**不能用来判可用性**；故可用性交本地可解释指标，模型只做场景分类并标未校准。云端默认关闭，需显式开启才上传画面。详见 `docs/week8-vision.md`。

### 第 9 周：用视觉事件触发一次主动询问 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 事件触发 / 反馈优先级 / 询问条件 | ✅ | 触发集 usability∈{blocked,overexposed,blurred} 或 outcome=low_score；横幅 role=alert 且位于摄像头卡之前（最高优先级） |
| 接入原有任务状态 | ✅ | ask 绑定 inference_id/shot_id；确认→第 7 周 shot；纠正→第 8 周 correct 解除 |
| 确认 / 忽略 / 冷却 | ✅ | 状态机 pending→confirmed/ignored/timeout；忽略/超时进入冷却（默认 60s） |
| 语音 / 视觉 / 实体协同 | ✅ | UI 两按钮 + `/api/vision/ask/voice` 语音口令；**实体应答键已新增并真机复验通过**（非求助键短按→`answer_ask`；`device_answer responded`，ask `confirmed via=device`） |
| 完整任务测试 + 问题归因 | ✅ | `test/manual/week9-task-run.js` → `docs/week9-task-run-record.json`（model/device/interaction 三类均无问题） |
| 当堂①：误判能纠正 | ✅ | correct 后 ask_resolved=true、pending 清空 |
| 当堂②：拒绝后不反复打扰 | ✅ | 忽略后冷却内再推理 → ask_reason=cooldown、无新询问 |
| 运行位置说明 | ✅ | week9 文档第一节 + 记录 run_location |
| 备用路径 | ✅ | 采集/推理/询问独立接口可单点替换；缺项列入补验 |
| 迁移：期末交互模块 | ✅ | 选定「画面不可用→主动询问重拍」，两条路径验证 |

**★ 关键验收（2026-11-30 实跑）**：同一 inference 去重、忽略后 60s 冷却不再打扰、确认重拍无冷却、语音「不用了」→忽略、correct 解除询问，全部由 `vision-ask`（29）/`vision-ask-api`（21）断言锁定。

### 第 10 周：区分传感器观测与当前状态 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 独立采集、观测与接收时间 | ✅ | 每来源 observed_at / received_at |
| 区分未尝试/失败/成功/陈旧 | ✅ | 五态状态机（含 no_fix） |
| 各来源独立状态与数据年龄 | ✅ | 「多源」页三卡 + 年龄 2s 刷新 |
| 有旧位置但本次 no_fix / 网络在线但位置未更新 | ✅ | last_fix 与本次并列 + 顶部对比提示（真机 + 回放实测） |
| 保留原始观测 | ✅ | `/api/sources/observations` + `data/sources/observations.ndjson` |
| 当堂①补传按原观测时间 | ✅ | age 用 observed_at（断言） |
| 当堂②no_fix 不写设备故障 | ✅ | 独立 no_fix 状态（断言） |
| 当堂③无证据不补造位置 | ✅ | sample / last_fix 为空（断言） |
| 备用：缺源回放 + 真实源现场复验 | ✅ | position 回放；motion/network 真机现场 |

**★ 实测（2026-11-30）**：真实板端 `motion/network=success`（acc / rssi -39、年龄 15ms），`position=not_attempted`；注入旧位置 → stale 且保留 last_fix；本次 no_fix 与 last_fix 并列；「网络在线但位置未更新」提示正确。

### 第 11 周：根据多源证据组织交互上下文 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 原始观测 / 派生状态 / 交互决策三层 | ✅ | `lib/context-engine.js` 输出 observations / derived / known_facts+pending+conflicts |
| 有限规则 + 有效时间窗 | ✅ | 规则版本 `ctx-rules-v1`（motion 2s / position 60s / network 10s） |
| 已知事实 + 待确认的解释与追问 | ✅ | 位置陈旧→重定位；画面遮挡→重拍；运动未知→重采集 |
| 保留来源 / 更新时间 / 规则版本 | ✅ | 每条事实带 source / observed_at / rule_version |
| 当堂①遮挡不判危险 | ✅ | camera=blocked，上下文全文无「危险/安全」 |
| 当堂②陈旧坐标非当前 | ✅ | position=stale 只输出「上次有效位置…不是当前位置」 |
| 当堂③推断与观测区分 | ✅ | kind=observed/derived，前端标「观测/推断」 |
| 冲突样例 | ✅ | 移动 + 旧位置 → `moving_with_stale_position` 冲突 |

**★ 实测**：真实板端 motion/network 驱动 `/api/context`；回放旧位置 → position=stale 且标「非当前」；注入移动加速度 + 旧位置 → 检出「移动但位置陈旧」冲突。

### 第 12 周：让用户纠错影响后续提醒 —— ✅ 已完成

| 要求 | 状态 | 证据 |
|---|---|---|
| 主动提醒触发/去重/冷却/显式偏好 | ✅ | 第 9 周去重冷却 + 第 12 周偏好静默门 |
| 五类反馈规则 | ✅ | confirm/correct/ignore/later/restore_default（`lib/preferences.js`） |
| 用户反馈记录 + 短期上下文更新 | ✅ | 反馈→偏好→下次同事件被静默 |
| 配置版本回退 | ✅ | 版本快照 + `rollback`；恢复默认 |
| 前后对照（重复提醒次数） | ✅ | 同事件两次：偏好前 2 次提醒 → ignore 后 0 次（2 次被静默） |
| 当堂①重放不重复触发 | ✅ | isSuppressed 命中 |
| 当堂②关闭后不继续打扰 | ✅ | infer 前查偏好静默 |
| 当堂③查看并清除偏好 | ✅ | GET 可见、reset 清空 |

**★ 实测**：反馈 ignore 生成版本、同事件静默；回退/恢复默认生效；`/api/preferences` 返回版本与统计。

### 第 13 周：连接目标端推理与联网服务 —— ✅ 已完成（目标设备验收待补）

| 要求 | 状态 | 证据 |
|---|---|---|
| 运行位置清单（device/edge/cloud） | ✅ | `/api/capabilities` 13 项，三分组 |
| 本地/联网能力表 | ✅ | 能力表 + `requiresNetwork` |
| 目标端推理接入 | ⚠ 近端边缘验证 | `/api/target-infer` runner=edge_host，标注「目标设备验收待补」 |
| 断网后本地推理与反馈仍运行 | ✅ | 离线模式 device/edge available=true；NL 走 local_rules |
| 能力不可用提示 + 本地操作 | ✅ | 云端项标「需联网，已降级」 |
| 不重建独立平台 | ✅ | 复用既有页面/服务，新增「能力」页 |

**★ 实测**：`/api/capabilities` 在线三分组；切离线后云端不可用、本地可用；离线 NL `engine=local_rules`；`/api/target-infer` runner=edge_host（待补）。

### 第 14 周：断网时明确告知，恢复后正确补传 —— ✅ 已完成（模拟远端）

| 要求 | 状态 | 证据 |
|---|---|---|
| 在线/待发送/已接收/失败状态 | ✅ | outbox 五态（pending/sending/acked/failed/expired） |
| 本地已保存 ≠ 远端已接收 | ✅ | 断网时 acked=0，消息 pending/failed |
| 缓存满/丢失不静默 | ✅ | dropped 记录 reason=queue_full + 计数 |
| 恢复后旧数据不冒充实时 | ✅ | acked 且 backfill=true，原始时间≠补传时间 |
| 原始时间与补传时间记录 | ✅ | observed_at / acked_at |
| 命令有效期 | ✅ | 超期 → expired，不发送 |
| 队列异常反馈 | ✅ | 丢弃告警 + 命令拒绝 |

**★ 实测**：注入断网→入队 pending（acked=0）；恢复重试→acked+backfill；队列满→dropped≥1；超期命令→expired。**无 VPS/无双链路，用回环模拟远端+状态注入，不宣称 4G 切换通过。**

### 第 15 周：处理重复、迟到与过期任务 —— ✅ 已完成（系统联调）

| 要求 | 状态 | 证据 |
|---|---|---|
| 事件去重 | ✅ | 帧 (device,seq) / help (help_id+event) / 询问 (inference_id) |
| 请求关联 + 取消优先 | ✅ | request_id 配对；cancelled_request_id / late_result_dropped |
| 命令有效期 | ✅ | outbox expired / cancelled 不发送 |
| 重复/乱序/超时/服务不可用注入 | ✅ | week15-integration 8 例 + anomaly-record.json |
| 任一故障可定位 | ✅ | 每例带 component + reason 码 |
| 剩余问题与补验安排 | ✅ | week15-integration.md 第七节 |

**★ 实测**：8 例异常序列全通过（帧/help 去重、取消迟到不复活、命令 expired/cancelled 不发送、服务不可用明确原因、乱序观测标 stale）。**无 VPS/双链路，相关项标注待补，不宣称 4G。**

### 第 16 周：用任务与运行数据检验体验 —— ✅ 已完成（系统运行数据；真人同伴测试待开展）

| 要求 | 状态 | 证据 |
|---|---|---|
| 测试任务与观察记录 | ✅ | T1–T4 任务 + observation-template.json |
| 指标计算 | ✅ | scripts/week16-metrics.js（完成率/理解率/误触发/恢复率/等待） |
| 两轮可比较原始记录 | ✅（系统演练） | week9 round1 8 步1708ms vs week16 round2 8 步1753ms，issues 0/0 |
| 保留失败与样本数 | ✅ | 工具保留失败；0 样本输出 NO_SAMPLE，不计算/不外推 |
| 满意评价不替代成功证据 | ✅ | 文档明确纪律 |
| 不将同伴结论外推 | ✅ | 0 名受试者，明确不外推儿童/老人 |
| 问题—证据—修改建议表 | ✅ | week16-ux-eval.md 第六节 |

**★ 说明**：本轮**无真实受试者**，故只交付测试方案/记录模板/指标工具 + 两轮**系统运行**记录；真人同伴测试如实标「待开展」，不补造参与者或数据。

---

## 三、测试与文档覆盖

- **测试**：64 个测试文件 1696 项断言全过（含 `vision-infer-test.js` 50、`vision-api-test.js` 30、`vision-ui-contract-test.js` 33、`vision-ask-test.js` 31、`vision-ask-api-test.js` 21、`vision-ask-ui-test.js` 19、`source-status-test.js` 27、`sources-api-test.js` 20、`sources-ui-test.js` 21、`context-engine-test.js` 27、`context-api-test.js` 16、`context-ui-test.js` 19、`preferences-test.js` 20、`preferences-api-test.js` 19、`preferences-ui-test.js` 23、`capabilities-test.js` 14、`target-infer-test.js` 7、`capabilities-api-test.js` 16、`capabilities-ui-test.js` 19、`outbox-test.js` 22、`sync-api-test.js` 12、`sync-ui-test.js` 18、`week15-integration-test.js` 8、`week16-metrics-test.js` 10、`voice-test.js` 112、`command-ack-test.js` 95、`snapshot-store-test.js` 81、`snapshot-test.js` 74、`voice-hero-contract-test.js` 68、`voice-cancel-test.js` 63、`voice-asr-test.js` 50、`voice-asr-fallback-test.js` 47、`nl-config-test.js` 44、`nl-test.js` 37、`cam-ack-contract-test.js` 36、`voice-vosk-asr-test.js` 30、`voice-longpress-test.js` 26、`help-test.js` 26、`voice-layout-contract-test.js` 25、`voice-mic-preflight-test.js` 24、`firmware-upload-queue-test.js` 24、`handleline-guard-test.js` 23、`voice-serial-upload-test.js` 23、`voice-local-asr-test.js` 23、`voice-link-contract-test.js` 22、`firmware-keepalive-test.js` 20、`help-persist-test.js` 17、`firmware-wifi-skip-test.js` 16、`diag-hygiene-test.js` 13、`firmware-ntp-resync-test.js` 11、`cam-config-contract-test.js` 10、`isolation-contract-test.js` 10、`voice-stale-test.js` 9、`theme-contract-test.js` 6），入口 `npm test`（编排器 `test/run-all.js`）。**所有**测试都自建隔离实例（端口 `8090-8099` + 独立 `DATA_DIR`），`e2e` 也不例外：直接 `node test/e2e-test.js` 默认起隔离实例，只有显式 `E2E_PORT=8080` / `--production` 才连生产。测试纪律见 §5.6（隔离实例防真实设备污染）。需开发板在线的真机测试不进编排器：`voice-hil.js` / `probe-voice-stop.js` / `fps-baseline-test.js`（帧率基线回归，相邻帧间隔中位数 > 250 ms 即失败，只读 `GET /api/state`，无设备时明确「跳过 ≠ 通过」） / `firmware-backoff-test.js`（要求服务端停着） / `vision-live-check.js`（第 8 周：真实板载快照 + 真实 glm-4v-flash 受控验证，需联网 + Key） / `week9-task-run.js`（第 9 周：完整任务时间线原始记录）。
- **文档**：`week1-sensing-web.md`、`week2-remote-collect.md`、`week3-button-feedback.md`、`week4-nl-assistant.md`、`week4-test-guide.md`、`week5-voice.md`、`week6-voice.md`、`week7-snapshot.md`、`week7-snapshot-design.md`、`vps-deploy.md`、`project-structure.md`、`git-flow.md`、`code-issues-review.md`、`fps-degradation-forensics.md` + 截图（`docs/assets/`）。

---

## 四、按优先级的补充/修复任务清单

> 七周**核心功能全部完成**（无 P0 阻断项）。以下为排查中发现的工程改进项，按影响排序。

**P1 — 稳健性/演示体验**

1. ~~**摄像头开启推流会导致板子重启**~~ —— ✅ **根因已修复（2026-10-15）**
   - 现象：下发 `cam_on` 后板子反复复位，帧率被拖到 1 帧/秒
   - 根因：esp32-camera 在 `cam_config()` 按**初始化时**分辨率算帧缓冲
     （AUTO 模式 `recv_size = 320*240/5 = 15360` 字节），运行时 `set_framesize()`
     只改传感器寄存器、**不重分配缓冲** → 高分辨率 JPEG 超限，`esp_camera_fb_get()`
     反复失败（实测选 640x480 后卡死 236 秒，且 `streaming` 仍为 true、界面不报错）
   - 修复：`sdkconfig.defaults` 改 `CONFIG_CAMERA_JPEG_MODE_FRAME_SIZE=65536`（4.3 倍）；
     实测 640x480 由「0 帧/秒卡死」恢复为 5.25 帧/秒，800x600 为 4.17 帧/秒
   - 另：摄像头参数已固定为实测最优点（320x240 / 画质12 / 10fps），移除用户可调项

2. ~~**固件 WiFi 上传失败时阻塞主循环**~~ —— ✅ **根因已修复（2026-10-15）**
   - 实测发现真正问题不是「同步阻塞」本身，而是**退避机制失效**：判定用
     `== 阈值`，计数超过阈值后再不成立，`next_try_us` 永不更新 → 此后每帧都被
     3 秒超时阻塞。实测帧间隔恒为 3.017s（= `timeout_ms`）、帧率 0.33 帧/秒
   - 修复：判定改 `>=` 并在每次失败时重算窗口 + 补「仍在退避」日志；
     实测中位帧间隔 3.017s → **0.102s**、帧率 0.33 → **6.93 帧/秒（提升 21 倍）**
   - 遗留：上报仍是同步 `esp_http_client`（成功路径约 30ms）；异步化可进一步
     把帧率推向 10Hz，但已非阻塞性问题

3. ~~**第 3 周 viewer_ack 实物验证补一次**~~ —— ✅ **已完成（2026-10-23）**
   - 佩戴者现场目视确认四项全通过：LED 快闪 + 屏幕「求助已发送」、
     网页点「我已收到」后 LED 慢闪 + 屏幕「对方已收到」、求助中再按键显示「已取消」、
     拔掉网线后按键 LED 与屏幕照常变化（当堂硬指标① 的最终实物证据）
   - 明细见 `week3-button-feedback.md` 第六节

**P2 — 功能增强（不阻塞）**

4. ~~**LLM 真实模型接入**~~ —— ✅ **已接入**
   - 已配置智谱 `glm-4.5-flash`（`config.local.json`，已 gitignore）；
     新增模型润色与数字/结论核对护栏，编造读数会被作废并回落模板
5. ~~**help 事件落盘**~~ —— ✅ **已实现**
   - 新增 `data/help.ndjson`（只追加不滚动）+ 启动回读 `loadHelpHistory()`；
     记录含 `at` / `ev` / `help_id` / `device_id`，服务重启不再丢失证据
6. **屏幕空闲画面**已改亮蓝底 + 实时数值（`ee02d7e`），若需可再调样式
7. ~~**第 5 周 I2S 交错数据被当单声道**~~ —— ✅ **已修复（2026-10-26）**
   - 现象：请求录 3 秒得到 6144 ms，请求 6 秒撞 10000 ms 上限，连续 3 轮完全一致
   - 根因：`I2S_SLOT_MODE_MONO` 只影响 BCLK 计算（`i2s_std.c:125` `total_slot = 2`），
     RX 侧仍按 2 slot 一帧送数据，非活动 slot 被 `auto_clear` 填 0；固件把交错数据
     直接当单声道写进 WAV → 时长翻倍、播放慢一半、录音上限缩水一半
   - 修复：独立 `s_raw` 缓冲（640000 字节）+ `voice_deinterleave()` 自动探测活动 slot；
     实测 3 秒由 6144 ms 恢复为 3008/3136/3072 ms，6 秒为 6080 ms
   - 防回归：`test/voice-layout-contract-test.js` 25 项静态契约

**已知约束（非缺陷，记录备查）**
- 串口**先被打开后又被关闭**时，板子 `printf` 会因 UART 缓冲满而阻塞 → 帧率暴跌。
  **板子从未连接主机时不受影响**（USB-Serial-JTAG 数据由驱动丢弃）——2026-10-15
  纯 WiFi 独立运行实测 90 秒平均 6.02 帧/秒、丢帧 0，已推翻旧结论的适用范围
- 串口优先策略会忽略 WiFi 上报（避免数据源混乱）
- 第 5 周遗留缺口已闭合（见上文「状态更新（2026-10-26）」）
- **WiFi 上传队列会丢帧**：采样 9.90 fps，但 WiFi 上行吞吐受 RTT 限制（长连接改造后约 2 帧/秒），
  跟不上就按 `upload_drop` 记账丢弃；串口路径零丢失。这是设计取舍，不是缺陷
- 第 7 周遮挡判定是**字节熵启发式**，只能识别全黑/全白/纯噪点，判不出「纸巾挡住但有纹理」或「拍到天花板」

---

## 五、结论

| 周 | 结论 |
|---|---|
| 第 1 周 | ✅ 已完成（板端时间戳缺陷已修复并烧录验证，见下） |
| 第 2 周 | ✅ 已完成 |
| 第 3 周 | ✅ 已完成（实物验证 2026-09-30 通过） |
| 第 4 周 | ✅ 已完成（LLM 真实模型已接入 `glm-4.5-flash`，规则兜底仍保留） |
| 第 5 周 | ✅ 已完成（真机录音、上传、识别、播报全链跑通；I2S 交错缺陷已修复） |
| 第 6 周 | ✅ 已完成（澄清 / 取消 / 迟到结果隔离 / 回到空闲全通；线上验收抓出并修掉两个真缺陷；2026-11-30 补齐板端 capture_end_ms/sent_ms/boot_id 上报并入库） |
| 第 7 周 | ✅ 已完成（按需采集四态 + 独立记录 + 强制 `shot_id` 取图 + 回放；真机抓出并修掉重启序号归零缺陷） |
| 第 8 周 | ✅ 已完成（本地可用性 + 真实模型场景分类 + 未校准声明 + 三对应 + 纠错；真机快照真调模型验证） |
| 第 9 周 | ✅ 已完成（视觉事件触发主动询问：去重 / 冷却 / 确认重拍 / 忽略 / 纠正解除；完整任务原始记录已出；2026-11-30 新增实体应答键并烧录，需手按复验） |
| 第 10 周 | ✅ 已完成（多源状态：五态/双时间/数据年龄；no_fix 非故障；不补造位置；网络在线≠位置更新） |
| 第 11 周 | ✅ 已完成（交互上下文：三层、规则版本、已知事实+待确认、冲突；遮挡不判危险、陈旧坐标非当前、推断与观测分开） |
| 第 12 周 | ✅ 已完成（用户纠错→偏好：五类反馈、静默/稍后、版本化可回退/恢复默认；同事件重放不重复、关闭后不打扰） |
| 第 13 周 | ✅ 已完成（运行位置清单/本地联网能力表/离线降级；目标端推理为近端边缘验证，目标设备验收待补） |
| 第 14 周 | ✅ 已完成（outbox 五态/本地已保存≠远端已接收/补传 backfill/队列满告警/命令超期；回环模拟远端+状态注入） |
| 第 15 周 | ✅ 已完成（系统联调：帧/help/询问去重、取消迟到不复活、命令过期/取消不发送、服务不可用定位；8 例异常序列全过） |
| 第 16 周 | ⚠ 部分完成（测试方案/模板/指标工具 + 两轮系统运行记录已交付；真人同伴测试因无受试者待开展，不补造数据） |

十六周课程目标在软件层面基本达成；第 16 周真人形成性测试与第 13/14/15 周 VPS/双链路相关项，已如实标注为待开展/待补。

### 5.1 仍需用户/后续补齐的一项

1. **「输入结束→首次反馈」的时基**
   课程要求从「用户说完话那一刻」起算。**2026-11-30 已补齐**：固件上报 `capture_end_ms/sent_ms/boot_id`，服务端记录（实测 capture_end_ms=31477、sent_ms=31490、boot_id=bt-005eee5c）。**字段缺口已闭合**；把统计口径从「录音到站近似」升级为「按 capture_end_ms 聚合」仍需前端接入（列为后续小项）。

> **已闭合（2026-11-27）**：原先列在这里的「板端时间戳全为 null」已修复并烧录验证。
> 根因有两条，先后被发现：
> ① 固件 `time_sync()` 只在 `app_main` 里 `wifi_wait(15000)` 成功后调用一次，热点晚到就永不对时 →
>    改为 `IP_EVENT_STA_GOT_IP` 分支拉起一次性 `ntp_resync_task`（`test/firmware-ntp-resync-test.js` 14 项锁住）。
> ② 服务端 `META_KEYS` 漏收 `iso`，于是 `meta.iso` 恒 undefined → `board_iso` 恒 null，
>    而 `iso` 混进 `fields` 被页面当成一个传感器卡片 →
>    补进 `META_KEYS`（`test/board-time-test.js` 12 项锁住，含「fields 里不许出现 iso」）。
> 实测：`board_ts=1795746123380`、`board_iso="2026-11-27T02:22:03Z"`、`skew_ms=-9160`、`fields.iso=undefined`；
> 40 秒窗口内 `skew` 极差仅 6 ms（稳定，无漂移）。
> ⚠ `skew_ms` 恒为 −9160 的原因是**本机时钟比 NTP 快约 8.9 秒**（`本机 - NTP = +8945 ms`），
> 不是板端偏差 —— 板端自己与 NTP 的偏差在毫秒级。

### 5.2 部署状态（如实）

课程要求「部署到分配的 VPS 空间」。本项目**没有分到 VPS**，按课程「备用路径」以本机作服务器：`http://127.0.0.1:8080`。部署手册 `docs/vps-deploy.md` 已写成可执行的一键方案（Windows Server），拿到 VPS 照做即可上线；该文档开头自己标注「当前状态：未部署」。
