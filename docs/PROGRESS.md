# 项目进度总账（逐周记录）

> 本文件是**唯一入口**：每周做了什么、发了哪个标签、看哪份文档，都能在这里查到。
> 顶部 AUTO 区块由 `node scripts/gen-progress.js` 从 Git 标签/分支/文档自动生成（勿手改）；
> 下面的逐周叙述手工维护，细节全部链接到 `docs/` 里的周文档。

<!-- AUTO:START -->
> HEAD：`4bbcc0d`（2026-12-14）
> 已推进到：**第 18 周**（最新发布标签 `v1.7.19-week18`）

| 周 | 发布标签 | 文档 |
|---|---|---|
| 第 1 周 | — | [week1-sensing-web.md](week1-sensing-web.md) |
| 第 2 周 | — | [week2-remote-collect.md](week2-remote-collect.md) |
| 第 3 周 | — | [week3-button-feedback.md](week3-button-feedback.md) |
| 第 4 周 | — | [week4-nl-assistant.md](week4-nl-assistant.md)<br>[week4-test-guide.md](week4-test-guide.md) |
| 第 5 周 | `v1.0.0-week5` | [week5-voice.md](week5-voice.md) |
| 第 6 周 | `v1.1.0-week6`<br>`v1.1.1-week6` | [week6-voice.md](week6-voice.md) |
| 第 7 周 | `v1.2.0-week7` | [week7-snapshot-design.md](week7-snapshot-design.md)<br>[week7-snapshot.md](week7-snapshot.md) |
| 第 8 周 | `v1.3.0-week8` | [week8-vision-design.md](week8-vision-design.md)<br>[week8-vision.md](week8-vision.md) |
| 第 9 周 | `v1.4.0-week9`<br>`v1.4.1-week9`<br>`v1.4.2-week9` | [week9-proactive-ask-design.md](week9-proactive-ask-design.md)<br>[week9-proactive-ask.md](week9-proactive-ask.md) |
| 第 10 周 | `v1.5.0-week10`<br>`v1.5.1-week10` | [week10-sources-design.md](week10-sources-design.md)<br>[week10-sources.md](week10-sources.md) |
| 第 11 周 | `v1.5.2-week11` | [week11-context-design.md](week11-context-design.md)<br>[week11-context.md](week11-context.md) |
| 第 12 周 | `v1.5.3-week12` | [week12-preferences-design.md](week12-preferences-design.md)<br>[week12-preferences.md](week12-preferences.md) |
| 第 13 周 | `v1.5.4-week13`<br>`v1.5.5-week13`<br>`v1.5.6-week13`<br>`v1.5.7-week13` | [week13-capabilities-design.md](week13-capabilities-design.md)<br>[week13-capabilities.md](week13-capabilities.md) |
| 第 14 周 | `v1.6.0-week14` | [week14-sync-design.md](week14-sync-design.md)<br>[week14-sync.md](week14-sync.md) |
| 第 15 周 | `v1.6.1-week15` | [week15-integration.md](week15-integration.md) |
| 第 16 周 | `v1.6.2-week16`<br>`v1.6.3-week16`<br>`v1.6.4-week16`<br>`v1.6.5-week16`<br>`v1.6.6-week16`<br>`v1.6.7-week16`<br>`v1.6.8-week16`<br>`v1.6.9-week16` | [week16-ux-eval.md](week16-ux-eval.md) |
| 第 17 周 | `v1.7.0-week17` | [week17-migration.md](week17-migration.md) |
| 第 18 周 | `v1.7.1-week18`<br>`v1.7.2-week18`<br>`v1.7.3-week18`<br>`v1.7.4-week18`<br>`v1.7.5-week18`<br>`v1.7.6-week18`<br>`v1.7.7-week18`<br>`v1.7.8-week18`<br>`v1.7.9-week18`<br>`v1.7.10-week18`<br>`v1.7.11-week18`<br>`v1.7.12-week18`<br>`v1.7.13-week18`<br>`v1.7.14-week18`<br>`v1.7.15-week18`<br>`v1.7.16-week18`<br>`v1.7.17-week18`<br>`v1.7.18-week18`<br>`v1.7.19-week18` | [week18-acceptance.md](week18-acceptance.md) |
<!-- AUTO:END -->

---

## 一、约定（怎么读这份记录）

- **周次必须可追溯**：提交 subject 带 `weekN`，发布标签一律 `vX.Y.Z-weekN`（见 [git-flow.md](git-flow.md)「三之二」）。
- **每份周文档**包含：问题与答案、需求逐条落地、实测证据、接口/配置、测试与文件、残余与缺项（不掩盖）。
- **设计先行**：架构级任务（新子系统）先写 `weekN-*-design.md`，经批准再实现。
- 状态口径：`✅ 完成`＝功能+测试+文档齐备；`⚠ 部分`＝受限项如实标注；`❌ 未做`＝需外部条件。

## 二、逐周记录

### 第 1 周 · 三轴传感 + Web 展示
- 文档：[week1-sensing-web.md](week1-sensing-web.md)　发布：`v1.0.0-week5`（含第 1–5 周累计）
- 做了什么：板端 QMA7981 采集 → 串口/WiFi 上报 → 服务端存储、查询 → 浏览器实时曲线与姿态。
- 未完成：VPS 未分配（本机 8080 代服务器）；「脱离 USB 纯 WiFi 上传」缺干净证据。

### 第 2 周 · 远程采集指令
- 文档：[week2-remote-collect.md](week2-remote-collect.md)
- 做了什么：页面下发采集命令，`request_id` 回环关联，板端回执 + 带同 id 的新观测，超时与在途幂等（P0 并发防护）。

### 第 3 周 · 按键 / 求助 / 实体反馈
- 文档：[week3-button-feedback.md](week3-button-feedback.md)
- 做了什么：ADC 按键识别、求助/取消事件、LED 与 LCD 反馈、命令 ack。
- 硬件限制：本板无扬声器/蜂鸣器，实体反馈只有 LED + 屏幕。

### 第 4 周 · 自然语言查询
- 文档：[week4-nl-assistant.md](week4-nl-assistant.md)、[week4-test-guide.md](week4-test-guide.md)
- 做了什么：自然语言 → 受限工具集（查询/采集/快照/帮助），回答带真实数据证据，不做越权动作。

### 第 5 周 · 语音链路
- 文档：[week5-voice.md](week5-voice.md)
- 做了什么：板载麦克风录音 → 上传 → 转写 → 意图 → 回复；浏览器 TTS 播报，无输出设备时屏幕大字兜底。
- 未完成：本机/板端无扬声器，「听到播报」未真实发声。

### 第 6 周 · 澄清与停止
- 文档：[week6-voice.md](week6-voice.md)　发布：`v1.1.0-week6`、`v1.1.1-week6`
- 做了什么：多候选澄清、取消链路、迟到结果隔离、回到空闲；时序测量修正。
- 补记：板端 `capture_end_ms/sent_ms/boot_id` 于第 13 周补上报（见下）。

### 第 7 周 · 按需图像
- 文档：[week7-snapshot-design.md](week7-snapshot-design.md)、[week7-snapshot.md](week7-snapshot.md)
- 做了什么：抓拍四态机（captured/failed/blocked/timeout）、单飞、旧帧拒绝、保留最近 5 张、强制 shot_id 关联。

### 第 8 周 · 视觉推理反馈
- 文档：[week8-vision-design.md](week8-vision-design.md)、[week8-vision.md](week8-vision.md)　发布：`v1.3.0-week8`
- 做了什么：本地可解释指标（亮度/对比度/拉普拉斯/灰度级/熵）判可用性，模型只做场景分类，分数标「未校准」；三处对应展示；人工纠正。
- 补记：云端 glm-4v-flash 已于第 9 周补丁启用（`v1.4.2-week9`）。

### 第 9 周 · 主动询问
- 文档：[week9-proactive-ask-design.md](week9-proactive-ask-design.md)、[week9-proactive-ask.md](week9-proactive-ask.md)、[week9-task-run-record.json](week9-task-run-record.json)　发布：`v1.4.0-week9`（+`v1.4.1`/`v1.4.2` 补丁）
- 做了什么：不可用/低分画面触发一次询问；按推理去重、冷却、超时；确认重拍/忽略/语音口令/纠正解除；九宫格任务记录。
- 补记：实体应答键于第 13 周补做并真机复验。

### 第 10 周 · 多源状态
- 文档：[week10-sources-design.md](week10-sources-design.md)、[week10-sources.md](week10-sources.md)　发布：`v1.5.0-week10`（+`v1.5.1` 软件修复）
- 做了什么：motion/network/position 三来源独立状态（未尝试/无有效解/成功/陈旧/失败）、观测与接收双时间、数据年龄按观测时间算、不补造位置、last_fix 对比。

### 第 11 周 · 交互上下文
- 文档：[week11-context-design.md](week11-context-design.md)、[week11-context.md](week11-context.md)　发布：`v1.5.2-week11`
- 做了什么：原始观测→派生状态（规则版本 `ctx-rules-v1`）→交互决策；已知事实（带来源/更新时间/observed|derived）+ 待确认 + 冲突；遮挡不判危险、陈旧坐标标非当前。

### 第 12 周 · 用户偏好
- 文档：[week12-preferences-design.md](week12-preferences-design.md)、[week12-preferences.md](week12-preferences.md)　发布：`v1.5.3-week12`
- 做了什么：confirm/correct/ignore/later/restore_default 五类反馈；静默/稍后；版本化可回退、恢复默认；与第 9 周询问闭环（显式「这次不用提醒」才静默）。

### 第 13 周 · 运行位置与联网服务
- 文档：[week13-capabilities-design.md](week13-capabilities-design.md)、[week13-capabilities.md](week13-capabilities.md)　发布：`v1.5.4`→`v1.5.7-week13`
- 做了什么：device/edge-host/cloud 能力清单；离线降级（云端不可用提示、NL 走本地规则、ASR 用 Vosk）；目标端推理适配（未配 TARGET_INFER_URL 时标「目标设备验收待补」）。
- 同期补记：真实网络探测、固件 `capture_end_ms` 上报、实体应答键真机复验、快照重启误报修复。

### 第 14 周 · 离线待同步
- 文档：[week14-sync-design.md](week14-sync-design.md)、[week14-sync.md](week14-sync.md)　发布：`v1.6.0-week14`
- 做了什么：outbox 五态（待发送/发送中/已接收/失败/过期）；本地已保存 ≠ 远端已接收；补传标 backfill + 原始/补传时间；队列满显式告警；命令超期不发送。无 VPS 时用回环模拟远端并标注。

### 第 15 周 · 重复 / 迟到 / 过期任务（系统联调）
- 文档：[week15-integration.md](week15-integration.md)、[week15-anomaly-record.json](week15-anomaly-record.json)　发布：`v1.6.1-week15`
- 做了什么：help 事件按 id 去重；outbox 命令可取消；8 例确定性异常序列（重复帧、重复 help、取消后迟到、服务不可用、过期命令、取消命令、乱序观测）全通过，每例带 component + reason。

### 第 16 周 · 用任务与运行数据检验体验
- 文档：[week16-ux-eval.md](week16-ux-eval.md)、[week16-observation-template.json](week16-observation-template.json)、[week16-task-round2-record.json](week16-task-round2-record.json)　发布：`v1.6.2-week16`→`v1.6.5-week16`
- 做了什么：任务 T1–T4、观察模板、指标工具（完成率/理解率/误触发/恢复率）；两轮系统运行记录对照（8 步，issues 0/0）。
- 未完成：**真人同伴测试待开展**（无受试者，不补造数据；工具 0 样本输出 NO_SAMPLE 且不外推）。
- 同期工程优化：仓库清理（`v1.6.3`）、旧 records 精简工具（`v1.6.4`）、多源/outbox 性能优化（`v1.6.5`，接口约 75×、内存 −30%、outbox 重启不丢）。
- v1.6.6–v1.6.9：逐周进度总账、导航改动与**撤销**（导航恢复原样）。

### 第 17 周 · 完成改进与个人项目迁移
- 文档：[week17-migration.md](week17-migration.md)　发布：`v1.7.0-week17`
- 做了什么：迁移 `lib/source-status.js` 到 `examples/personal-migration/`（自包含副本），新增 HTTP 输入源与核心用例；在真实接口上实测（motion/network 成功、position 未尝试且不编造坐标）；新增回归测试 10 项；代码解释（输入/状态/输出/失败处理）与前后对照写入文档。

### 第 18 周 · 现场验收与联合复盘
- 文档：[week18-acceptance.md](week18-acceptance.md)　发布：`v1.7.1-week18`
- 做了什么：一个正常任务（实时传感 + 多源 + 上下文）与一个失败任务（视觉推理 404 明确报错 + 第 15 周异常序列）现场运行记录；核对真实模型/实体操作/运行位置/数据来源/版本；**未完成能力明确列出**（VPS、纯 WiFi、真机音频、目标端推理、4G、真人测试、云 ASR）；联合复盘与归档索引。

## 二之二、第 18 周之后的工程优化（按发布顺序）

> 课程内容已全部完成，以下是对项目的持续优化；每项都有测试与带周次的发布标签，可逐条回溯。

| 标签 | 内容 | 验证 |
|---|---|---|
| `v1.7.4-week18` | 消除端口「探测→监听」竞态（无分段时交系统分配） | 并发全套 2 连跑全绿 |
| `v1.7.5-week18` | 新增 docs/INDEX.md 文档索引；voice 测试不再残留临时目录 | 全套全绿 |
| `v1.7.6-week18` | 静态审计驱动：语音运行位置文案改为实际实现；CANCELLED_RIDS 定期清理 | 审计 0 处未调用；全套全绿 |
| `v1.7.7-week18` | 抽出 lib/parse-utils.js、lib/level-and-numbers.js | 23 项新测试；全套全绿 |
| `v1.7.8-week18` | 抽出 lib/wav.js（WAV 头解析） | 14 项新测试；全套全绿 |
| `v1.7.9-week18` | 新增 GitHub Actions 测试工作流（Node 22/24） | CI 已在 GitHub 运行 |
| `v1.7.10-week18` | CI 修复：安装 Pillow；缺 Pillow 时视觉测试明确跳过 | GitHub Actions 两次运行均 success |
| `v1.7.11-week18` | 抽出 lib/voice-timings.js（p50 / 时序视图） | 15 项新测试；全套全绿 |
| `v1.7.12-week18` | 抽出 public/lib/ui-pure.js（errno 翻译、麦克风判定） | 11 项新测试；浏览器实测 |
| `v1.7.13-week18` | 抽出 public/lib/chart-pure.js（滑动平均、二分查找） | 12 项新测试；浏览器实测 |
| `v1.7.14-week18` | 抽出 public/lib/fmt-pure.js（转义、时钟、数字、相对时间） | 22 项新测试；浏览器实测 |
| `v1.7.15-week18` | 抽出 public/lib/voice-event-pure.js（事件行纯逻辑） | 13 项新测试；浏览器实测 |

**规模变化**：server.js 5641 → 5506 行；public/app.js 3955 → 3864 行；测试 65 → 73 个文件、1697 → 1817 项断言。
**测试编排**：默认 4 路并发约 33 秒（原串行约 110 秒）。
## 三、跨周遗留（等外部条件，不假装完成）

| 项 | 原因 | 需要的条件 |
|---|---|---|
| VPS 真实部署 | 未分配服务器 | 提供 VPS 后按 [vps-deploy.md](vps-deploy.md) 一键部署 |
| 纯 WiFi 脱离 USB 的证据 | 板子经 USB 串口供电/通信 | 拔 USB 或独立电源后取证 |
| 真机音频验收（第 5/6 周） | 本机与板端无麦克风/扬声器 | 麦克风 + 扬声器或共享音频站 |
| 目标端真实推理（第 13 周） | 无教师保底目标端模型 | `TARGET_INFER_URL` / 目标端运行包 |
| 云 ASR（GLM-ASR） | 账号缺资源包（429） | 开通资源包 |
| 4G 双链路切换（第 14/15 周） | 无双链路设备 | 仅对已验证双链路设备实施 |
| 真人同伴测试（第 16 周） | 无受试者 | 组织 1–3 名自愿成年同伴 |

## 四、当前状态

- 分支：`master` = `develop`，工作区干净。
- 测试：74 个测试文件 / 1817 项断言（以 `npm test` 实跑为准）；默认 4 路并发约 33s，`--serial` 约 110s。
- 页面：12 个功能页分页导航（实时/采集/求助/摄像头/多源/上下文/偏好/能力/同步/记录/自然语言/语音）。
