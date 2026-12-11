# ESP32 传感器实时 Web 监控平台

通过 USB 串口（或 WiFi）读取 ESP32 开发板的真实传感器数据，实时展示在网页上。
**开发板拔掉后，页面立即清空所有数值并提示"未检测到开发板"——平台不含任何模拟/随机/占位数据。**

> 📘 **逐周进度总账**：[docs/PROGRESS.md](docs/PROGRESS.md) —— 第 1–18 周做了什么、发布了哪个带周次的标签、看哪份文档，一处可查。
> 🗂 **文档索引**：[docs/INDEX.md](docs/INDEX.md) —— 按「进度 / 每周记录 / 工程流程 / 素材」分类的全部文档入口。
> （当前进度：第 18 周；测试 65 个文件 / 1772 项断言。）

## 一、快速开始

### 1. 启动平台

双击 `start.bat`，或在项目目录执行：

```bash
npm start          # 等价于 node server.js
```

启动后浏览器访问 <http://localhost:8080>

> **部署到 VPS（可选）**：本项目是单进程 Node.js 服务，无数据库、无构建步骤。
> Windows Server 上可一键部署为开机自启服务：
>
> ```powershell
> .\scripts\deploy-vps.ps1          # 装依赖 + 注册计划任务 + 防火墙 + 探活
> .\scripts\deploy-vps.ps1 -Status  # 查状态
> .\scripts\deploy-vps.ps1 -Uninstall
> ```
>
> 使用 `config.vps.json`（已关闭串口自动探测 —— VPS 上没有开发板）。
> 完整手册见 [`docs/vps-deploy.md`](docs/vps-deploy.md)。
> **当前状态：VPS 待补**（本组暂无分配的 VPS，按课程备用路径以本机作服务器）。

### 2. 烧录固件到 ESP32-S3-EYE

本项目当前使用 **ESP-IDF 工程** `firmware/s3eye_imu_idf/`（Arduino 草稿为早期版本，已不用）。

先填配置 —— **WiFi 密码不要写进 `app_config.h`**（该文件会提交到仓库），
复制模板到本地私密文件（已被 `.gitignore` 忽略）：

```bash
cd firmware/s3eye_imu_idf/main
cp app_config.local.h.example app_config.local.h   # 然后编辑它，填 WiFi / 服务器 IP / 设备 ID
```

然后：

```bash
npm run firmware:build     # 编译
npm run firmware:flash     # 编译并烧录到 COM4
npm run firmware:monitor   # 串口监视（Ctrl+] 退出）
```

> 烧录前请在网页点「**释放串口**」——Windows 串口是独占的。
> 这三个脚本走 `scripts/idfwrap.py`，它已处理好 MSYS 与 ESP-IDF Python 环境，无需手动 export。

### 3. 接线（可选）

**各芯片的 ADC 引脚完全不同**，固件已按型号自动切换（不用手动改代码）：

| 芯片 | ADC1 可用引脚 | 固件默认值 |
|---|---|---|
| **ESP32-S3** | GPIO1~GPIO10 | **GPIO4、GPIO5** |
| ESP32（经典款） | GPIO32~GPIO39 | GPIO34、GPIO35 |
| ESP32-C3 / C6 / H2 | GPIO0~GPIO4（GPIO0 是启动脚，别用） | GPIO3、GPIO4 |

> ESP32-S3 注意：**不要**用 GPIO26~32（Flash/PSRAM）和 GPIO33~37（八线 PSRAM）。
> DHT22 默认接 GPIO4 —— 若与上面的 ADC0 冲突，改 `DHT_PIN` 或 `ADC_PIN_0` 即可。

信号范围 **0~3.3V，超过会烧 IO**。

### 4. 查看数据

开发板上电后，平台会自动识别串口并连接，页面顶部状态变为绿色「已连接 · 串口」，随后显示实时数值、趋势曲线与原始数据日志。

## 二、断开行为（关键）

平台区分**三种状态**，由 `config.json` 的 `stalePolicy` 控制停采后的行为（默认 `keep`，契合作业「停采后保留旧时间、提示未更新」要求）：

| 状态 | 触发 | 页面表现 |
|---|---|---|
| **实时**(live) | 持续收到真实数据 | 绿色「已连接」，数值与曲线实时刷新 |
| **停采保留**(stale) | 收到过数据但超过 `staleAfterMs`（默认 5s）无新数据 | 黄色「已停采 · 保留末次数据」+「未更新」徽章，**保留最后一次真实值与旧时间** |
| **离线**(cleared) | 串口 `close`（物理拔线）/ 手动「释放串口」 | 立即清空全部数值与曲线，横幅提示「未检测到开发板」，**无任何模拟数据** |

> `stalePolicy: 'clear'` 时，停采超过 `offlineAfterMs`（默认 15s）会进一步清空（满足"拔线即无数据"的原始要求）。物理拔线/手动释放**在任何策略下都立即清空**。

| 情况 | 页面表现 |
|---|---|
| 拔掉 USB（串口 close） | 立即清空全部数值与曲线，横幅提示「未检测到开发板」 |
| 驱动未上报拔线 | 超过 `offlineAfterMs`（默认 15s）无任何数据 → 判定设备已移除，同样清空 |
| 上报非 JSON / 无数值 | 只记入「原始数据」日志，**不作为数据显示** |

离线时所有卡片显示占位符，重新插上开发板后自动重连并恢复显示。

## 三、目录结构

```
imu-monitor/                    # ← 本项目即一个自包含文件夹，所有文件都在此目录内
│   ├── project-structure.md                    # 目录职责、命名规范、「新文件该放哪」的判定顺序
├── server.js                 # 后端：串口管理 + HTTP + WebSocket 推送 + NDJSON 落盘
├── config.json               # 配置文件（端口、波特率、超时、字段单位与中文名）
├── README.md                 # 本文件：运行/接线/验证说明
├── ASSIGNMENT.md             # 课程作业提交说明（分工/单位时间核对/风险/部署/一人一记录）
├── package.json
├── start.bat                 # 一键启动（双击即可）
├── .gitignore                # 排除构建产物 / 依赖 / 运行时数据
├── server.js                                   # 后端入口：串口管理 + HTTP + WebSocket 推送 + NDJSON 落盘
├── lib/                                        # 服务端可复用模块（无入口逻辑，可单独测试）
│   ├── voice-serial-rx.js                      # 串口语音组装器：voice_begin/chunk/end 三段落 → 完整 WAV
│   ├── voice-local-asr.js                      # 本机离线识别 A：Windows System.Speech（含高通 + 归一化预处理）
│   └── voice-vosk-asr.js                       # 本机离线识别 B：Vosk 中文模型（首选，识别质量更好）
├── config.json                                 # 主配置（端口、波特率、超时、字段单位与中文名）
├── config.local.json.example                   # 本地私密配置模板（复制成 config.local.json 后填 Key；后者不进库）
├── config.vps.json                             # VPS 部署用的配置变体
├── README.md                                   # 本文件：运行 / 接线 / 验证说明
├── ASSIGNMENT.md                               # 课程作业提交说明（分工 / 单位时间核对 / 风险 / 部署）
├── package.json                                # 依赖与脚本入口（npm test → test/run-all.js）
├── start.bat                                   # 一键启动（双击即可）
├── .gitignore                                  # 排除构建产物 / 依赖 / 运行时数据 / 私密配置
├── scripts/                                    # 运维与构建脚本（不含产品逻辑）
│   ├── idfwrap.py                              # ESP-IDF 构建 / 烧录封装（自动注入工具链环境）
│   ├── set_wifi.py                             # 一键切换板端 WiFi 配置（自动检测本机 IP）
│   ├── deploy-vps.ps1                          # Windows Server VPS 一键部署（开机自启 + 防火墙 + 探活）
│   ├── audit-unused.js                         # 代码审计：未使用的函数 / 空 catch / 注释掉的死代码（只读）
│   ├── audit-api.js                            # 代码审计：前后端接口交叉核对，找潜在 404（只读）
│   ├── audit-dup.js                            # 代码审计：重复函数体 / ≥85% 相似函数（只读）
│   ├── asr/                                    # 识别引擎脚本（由 lib/ 的适配层调用）
│   │   ├── asr-local.ps1                       # System.Speech 封装（★ 必须存成带 BOM 的 UTF-8）
│   │   └── asr-vosk.py                         # Vosk / Kaldi 封装（输出 UTF-8 JSON，控制台乱码不影响结果）
│   └── vision/                                 # 视觉指标 / 推理脚本（由 lib/ 的适配层调用）
│       └── image-metrics.py                    # 本地可解释画面指标：拉普拉斯方差 / 亮度 / 对比度 / 字节熵
├── docs/                                       # 周次文档、评审记录与素材
│   ├── vps-deploy.md                           # VPS 部署手册（Windows Server，含编译环境坑与排查表）
│   ├── week1-sensing-web.md                    # 第 1 周：真实传感数据的采集、上送与验证（三方分工、单位与时间核对）
│   ├── week2-remote-collect.md                 # 第 2 周：远程采集协议、状态图、时序图、实测记录
│   ├── week3-button-feedback.md                # 第 3 周：按键触发与物理反馈闭环
│   ├── week4-nl-assistant.md                   # 第 4 周：自然语言查询与请求采集（受限工具 + 诚实性回复）
│   ├── week4-test-guide.md                     # 第 4 周：LLM 配置与验收步骤
│   ├── week5-voice.md                          # 第 5 周：按键录音 → 上传 → 识别与播报（含 I2S 交错缺陷复盘）
│   ├── week6-voice.md                          # 第 6 周：澄清上下文、任务取消、迟到结果隔离、时序测量
│   ├── week7-snapshot.md                       # 第 7 周：按需环境图像采集（四态机、采集时间、遮挡判定）
│   ├── week7-snapshot-design.md                # 第 7 周：采集功能的设计与取舍（先设计后实现）
│   ├── week8-vision-design.md                  # 第 8 周：视觉推理反馈的设计规格（先设计后实现）
│   ├── week8-vision.md                         # 第 8 周：视觉识别反馈闭环（双层判定、未校准、三对应、真实验证）
│   ├── week9-proactive-ask-design.md           # 第 9 周：主动询问的设计规格（先设计后实现）
│   ├── week9-proactive-ask.md                  # 第 9 周：主动询问完成记录与残余风险
│   ├── week9-task-run-record.json              # 第 9 周：完整任务测试原始记录（时间线 + 问题归因）
│   ├── week10-sources-design.md                # 第 10 周：多源状态设计规格（先设计后实现）
│   ├── week10-sources.md                       # 第 10 周：多源状态完成记录（观测 vs 当前、年龄、no_fix、不造位置）
│   ├── week11-context-design.md                # 第 11 周：交互上下文设计规格（先设计后实现）
│   ├── week11-context.md                       # 第 11 周：交互上下文完成记录（三层、已知/待确认、冲突、当堂验证）
│   ├── week12-preferences-design.md            # 第 12 周：用户偏好设计规格（先设计后实现）
│   ├── week12-preferences.md                   # 第 12 周：偏好完成记录（五类反馈、版本回退、前后对照）
│   ├── week13-capabilities-design.md           # 第 13 周：运行位置与能力设计规格（先设计后实现）
│   ├── week13-capabilities.md                  # 第 13 周：能力完成记录（运行位置、离线降级、目标端推理待补）
│   ├── week14-sync-design.md                   # 第 14 周：离线待同步设计规格（先设计后实现）
│   ├── week14-sync.md                          # 第 14 周：离线/恢复完成记录（双重状态、补传、队列满）
│   ├── week15-integration.md                   # 第 15 周：系统联调（重复/迟到/过期、异常序列、剩余问题）
│   ├── week15-anomaly-record.json              # 第 15 周：确定性异常序列测试记录
│   ├── week16-ux-eval.md                       # 第 16 周：体验评估（任务/观察/指标/两轮对照/局限）
│   ├── week16-observation-template.json        # 第 16 周：真人观察记录模板（空，不补造）
│   ├── week16-task-round2-record.json          # 第 16 周：第 2 轮系统任务运行记录（system_rehearsal）
│   ├── repo-cleanup.md                          # 仓库整理/清理规范（npm run clean）
│   ├── performance-notes.md                     # 性能/健壮性优化记录（多源尾部加载、outbox 落盘、轮转）
│   ├── week3-flash-evidence.txt                # 第 3 周烧录留存证据（整理版）
│   ├── code-issues-review.md                   # 代码问题评审记录（含历次复查与更正）
│   ├── course-weeks-review.md                  # 课程周次对照检查
│   ├── project-structure.md                    # 目录职责、命名规范、新文件该放哪的五步判定
│   ├── fps-degradation-forensics.md            # 帧率退化取证：设计缺陷 + 触发条件 + 放大器
│   └── assets/                                 # 截图与 UI 原型（文档引用的二进制都放这里）
│       ├── help-page.png                       # 教学求助页截图
│       ├── week4-ask-page.png                  # 自然语言页截图
│       ├── ui-concept.html                     # UI 原型 A：克制极简 + 像素材质
│       └── ui-concept-pixel.html               # UI 原型 B：纯像素抖动风（Fusion Pixel 点阵中文）
├── data/                                       # NDJSON 持久化（运行后生成）：records / help / voice 子目录
├── recordings/                                 # 录制导出的 CSV（运行后生成）
├── public/                                     # 前端静态资源
│   ├── index.html                              # 监控页面（实时监控 / 远程采集 / 教学求助 / 记录与设备 / 语音 / LLM 配置）
│   ├── style.css                               # 全部样式（CSS 变量 token 体系 + 浅色 / 深色双主题）
│   └── app.js                                  # WebSocket 接收、卡片渲染、Canvas 绘制、记录查询、分页路由、主题切换
├── firmware/                                   # 固件工程
│   ├── s3eye_imu_idf/                          # ★ 当前使用：ESP-IDF 工程（QMA7981 三轴 + 10Hz 上报 + 校准）
│   │   ├── CMakeLists.txt                      # 顶层工程定义
│   │   ├── sdkconfig.defaults                  # 默认构建配置（含摄像头 JPEG 缓冲 64 KB）
│   │   ├── tools/gen_font.py                   # LCD 点阵字模生成（输出 lcd_font.h + 预览图）
│   │   └── main/                               # 组件源码
│   │       ├── main.c                          # 主程序：IMU / 组帧 / USB-CDC + WiFi 上报 / 按键 / LED / LCD
│   │       ├── voice_record.c                  # 第 5 周：按键录音 → I2S 去交错 → WAV → 串口 / WiFi 上传
│   │       ├── lcd_font.h                      # 自动生成的点阵字模（中文 32×32 × 25 字 + ASCII 8×16）
│   │       └── app_config.h                    # ★ 唯一需要改的配置：WiFi 凭据 / 服务器 IP / 设备 ID
│   ├── esp32_monitor.ino                       # （旧）Arduino USB 串口版草稿
│   ├── esp32_monitor_wifi.ino                  # （旧）Arduino 通用 WiFi 版草稿
│   └── s3eye_imu_wifi/                         # （旧）Arduino S3-EYE 专用草稿
│       └── s3eye_imu_wifi.ino                  # 同上
└── test/                                       # 自动化测试与手工脚本
    ├── run-all.js                              # ★ 全套测试编排器（npm test 入口，自动分配隔离端口）
    ├── .test-config.json                       # 测试隔离配置夹具（autoDetect:false）—— 必须提交
    ├── .test-nl-config.json                    # NL 测试夹具 —— 必须提交
    ├── manual/                                 # 需真机 / 手工执行，不进编排器（每个文件头写了用法）
    │   ├── voice-hil.js                        # 第 5 周真机端到端：录音 → 上传 → 独立解码复核电平
    │   ├── probe-voice-stop.js                 # 第 5 周真机探针：多轮 start/stop 时长稳定性
    │   ├── fps-baseline-test.js                # 帧率基线：相邻帧间隔中位数超阈值即失败（打 8080 实例）
    │   ├── fps-upload-correlate.js             # 帧率取证：RTT 与上传间隔的相关性
    │   ├── firmware-backoff-test.js            # 固件退避回归（要求服务端停着）
    │   ├── backoff-hil.js                      # 硬件在环：退避行为回归（自己停 / 起服务端）
    │   ├── cam-repro.js                        # 硬件在环：摄像头推流复现（含重启检测）
    │   ├── serial-forensics.js                 # 硬件在环：被动串口取证（复位 / 崩溃特征，只读）
    │   ├── upload-block-forensics.js           # 硬件在环：上传阻塞对帧率的量化
    │   ├── records-pollution-check.js          # 真实 records.ndjson 污染取证（before/after/status）
    │   ├── week4-verify.js                     # 第 4 周：直连 8080 现网验收自检
    │   └── listen.js                           # 原样监听某串口 N 秒（调试用，不参与断言）
    │
    │   —— 以下 36 个自动化测试由 test/run-all.js 编排 ——
    ├── theme-contract-test.js                  # 前端主题契约：app.js 读的 CSS 变量三套主题都要有（静态）
    ├── isolation-contract-test.js              # 测试隔离契约：自建 server 的测试必须隔离 DATA_DIR（静态）
    ├── help-history-ui-test.js                 # 求助历史展示契约：事件名映射完整、元素 id 一致（静态）
    ├── cam-ack-contract-test.js                # 摄像头回执契约：ack、no_camera 如实上报、errno 翻译（静态）
    ├── cam-config-contract-test.js             # 摄像头参数固定为实测最优档（静态）
    ├── acceptance-test.js                      # 全链路验收：固件帧 → 落盘 → 页面 → 停采（端口 8096）
    ├── e2e-test.js                             # 链路自检：空状态 / 上报解析 / 停采保留 / 断开清空
    ├── storage-test.js                         # 持久化 + 查询 + 停采保留（端口 8099）
    ├── p0-dedup-test.js                        # 请求去重 / 幂等（端口 8097）
    ├── verify-test.js                          # 本组身份校验：device ↔ expectedDeviceId（端口 8095）
    ├── feature-test.js                         # 诊断接口 / 录制导出 / CSV（端口 8093）
    ├── parse-test.js                           # 通用解析：JSON / 键值 / 中文键（端口 8094）
    ├── ws-test.js                              # WebSocket sample / stale / cleared 推送结构
    ├── help-test.js                            # 第 3 周：教学求助闭环（端口 8097）
    ├── help-persist-test.js                    # 第 3 周：求助事件落盘与启动回读（端口 8092）
    ├── nl-test.js                              # 第 4 周：意图解析与诚实性回复
    ├── nl-config-test.js                       # 第 4 周：LLM 配置增删改查与降级（端口 8095）
    ├── handleline-guard-test.js                # 空帧守卫：只含元数据的帧不落盘（端口 8091）
    ├── voice-test.js                           # 第 5 周：语音链路接口契约 + 合成 WAV（端口 8090）
    ├── voice-layout-contract-test.js           # 第 5 周：WAV 数据布局静态契约（去交错）
    ├── voice-longpress-test.js                 # 第 5 周：长按 2 秒录音的静态契约
    ├── voice-mic-preflight-test.js             # 第 5 周：识别前麦克风自检（无设备须如实说明）
    ├── voice-asr-test.js                       # 第 5 周：服务端转写接口（URL 归一化 / 失败分类 / 零外发）
    ├── voice-asr-fallback-test.js              # 云端转写失败自动回退本机（429 场景）
    ├── voice-serial-upload-test.js             # 录音 WAV 走 USB 串口回传（组装器行为 + 契约）
    ├── voice-local-asr-test.js                 # 本机离线识别（System.Speech）：真识别 + 静音不瞎猜
    ├── voice-vosk-asr-test.js                  # 本机离线识别（Vosk）：真识别 + 引擎优先序
    ├── voice-link-contract-test.js             # 链路自检面板：板端在线 / 上传通道 / 板端 WiFi
    ├── voice-stale-test.js                     # 旧语音快照超过 10 分钟按历史渲染
    ├── voice-hero-contract-test.js             # 语音页决策卡 + 指示灯四档图案与心跳
    ├── voice-cancel-test.js                    # 第 6 周：取消链路、澄清上下文、request_id 防覆盖、时序
    ├── snapshot-store-test.js                  # 第 7 周：采集记录仓库（四态机、单飞、旧帧拒绝、保留 5 张）
    ├── snapshot-test.js                        # 第 7 周：按需采集接口与页面契约（本次成功/失败/遮挡）
    ├── vision-infer-test.js                    # 第 8 周：视觉推理核心（本地可用性、场景收敛、越界裁剪、outcome 分支、纠正）
    ├── vision-api-test.js                      # 第 8 周：视觉接口（隔离实例、cloud_disabled 隐私闸门、三对应、纠正）
    ├── vision-ui-contract-test.js              # 第 8 周：前端契约（未校准声明、禁准确率、无坐标字段）
    ├── vision-ask-test.js                      # 第 9 周：主动询问状态机（触发/去重/冷却/超时/确认/忽略/纠正解除）
    ├── vision-ask-api-test.js                  # 第 9 周：询问接口（隔离实例、冷却不打扰、语音口令、纠正解除）
    ├── vision-ask-ui-test.js                   # 第 9 周：前端契约（横幅最高优先级、两按钮、语音接线）
    ├── source-status-test.js                   # 第 10 周：多源状态机（五态/双时间/陈旧/no_fix/last_fix）
    ├── sources-api-test.js                     # 第 10 周：多源接口（隔离实例、补传按观测时间、no_fix、注入限制）
    ├── sources-ui-test.js                      # 第 10 周：前端契约（多源页、年龄、对比提示、不造坐标）
    ├── context-engine-test.js                  # 第 11 周：交互上下文引擎（三层/规则/冲突/无危险）
    ├── context-api-test.js                     # 第 11 周：/api/context（隔离实例、陈旧非当前、冲突）
    ├── context-ui-test.js                      # 第 11 周：前端契约（三层、观测/推断、规则版本）
    ├── preferences-test.js                     # 第 12 周：偏好引擎（五类反馈/静默/版本回退/重置）
    ├── preferences-api-test.js                 # 第 12 周：/api/preferences*（隔离实例、回退、恢复默认）
    ├── preferences-ui-test.js                  # 第 12 周：前端契约（偏好页、版本、统计、非自动学习）
    ├── capabilities-test.js                    # 第 13 周：能力目录（device/edge/cloud、离线降级）
    ├── target-infer-test.js                    # 第 13 周：目标端推理适配器（target_device/edge_host、待补）
    ├── capabilities-api-test.js                # 第 13 周：/api/capabilities* + 离线 NL 降级 + target-infer
    ├── capabilities-ui-test.js                 # 第 13 周：前端契约（能力页、断网开关、待补提示）
    ├── outbox-test.js                          # 第 14 周：离线待同步队列（五态/容量/丢弃/命令TTL/backfill）
    ├── sync-api-test.js                        # 第 14 周：/api/sync* + 回环模拟远端 + 断网注入
    ├── sync-ui-test.js                         # 第 14 周：前端契约（同步页、双状态、补传、丢弃告警）
    ├── week15-integration-test.js              # 第 15 周：系统联调异常序列（重复/取消/过期/服务不可用/乱序）
    ├── week16-metrics-test.js                  # 第 16 周：体验指标计算器单测（仅公式；synthetic 夹具）
    ├── command-ack-test.js                     # 第 5 周：命令 ack 五态区分
    ├── diag-hygiene-test.js                    # 诊断口径：日志行不计入无效行、设备路径不被 WiFi 冒充
    ├── firmware-wifi-skip-test.js              # 固件：WiFi 未连不刷屏、upload_skip、断线指数退避
    ├── firmware-upload-queue-test.js           # 固件：上传队列与采样解耦
    ├── firmware-keepalive-test.js              # 固件：长连接复用
    ├── firmware-ntp-resync-test.js             # 固件：开机没对成时拿到 IP 补做一次 NTP（14 项）
    └── board-time-test.js                      # 板端时间三列（board_ts / board_iso / skew_ms）落盘（12 项）
```bash
npm start          # 等价于 node server.js
```

启动后浏览器访问 <http://localhost:8080>

> **部署到 VPS（可选）**：本项目是单进程 Node.js 服务，无数据库、无构建步骤。
> Windows Server 上可一键部署为开机自启服务：
>
> ```powershell
> .\scripts\deploy-vps.ps1          # 装依赖 + 注册计划任务 + 防火墙 + 探活
> .\scripts\deploy-vps.ps1 -Status  # 查状态
> .\scripts\deploy-vps.ps1 -Uninstall
> ```
>
> 使用 `config.vps.json`（已关闭串口自动探测 —— VPS 上没有开发板）。
> 完整手册见 [`docs/vps-deploy.md`](docs/vps-deploy.md)。
> **当前状态：VPS 待补**（本组暂无分配的 VPS，按课程备用路径以本机作服务器）。

### 2. 烧录固件到 ESP32-S3-EYE

本项目当前使用 **ESP-IDF 工程** `firmware/s3eye_imu_idf/`（Arduino 草稿为早期版本，已不用）。

先填配置 —— **WiFi 密码不要写进 `app_config.h`**（该文件会提交到仓库），
复制模板到本地私密文件（已被 `.gitignore` 忽略）：

```bash
cd firmware/s3eye_imu_idf/main
cp app_config.local.h.example app_config.local.h   # 然后编辑它，填 WiFi / 服务器 IP / 设备 ID
```

然后：

```bash
npm run firmware:build     # 编译
npm run firmware:flash     # 编译并烧录到 COM4
npm run firmware:monitor   # 串口监视（Ctrl+] 退出）
```

> 烧录前请在网页点「**释放串口**」——Windows 串口是独占的。
> 这三个脚本走 `scripts/idfwrap.py`，它已处理好 MSYS 与 ESP-IDF Python 环境，无需手动 export。

### 3. 接线（可选）

**各芯片的 ADC 引脚完全不同**，固件已按型号自动切换（不用手动改代码）：

| 芯片 | ADC1 可用引脚 | 固件默认值 |
|---|---|---|
| **ESP32-S3** | GPIO1~GPIO10 | **GPIO4、GPIO5** |
| ESP32（经典款） | GPIO32~GPIO39 | GPIO34、GPIO35 |
| ESP32-C3 / C6 / H2 | GPIO0~GPIO4（GPIO0 是启动脚，别用） | GPIO3、GPIO4 |

> ESP32-S3 注意：**不要**用 GPIO26~32（Flash/PSRAM）和 GPIO33~37（八线 PSRAM）。
> DHT22 默认接 GPIO4 —— 若与上面的 ADC0 冲突，改 `DHT_PIN` 或 `ADC_PIN_0` 即可。

信号范围 **0~3.3V，超过会烧 IO**。

### 4. 查看数据

开发板上电后，平台会自动识别串口并连接，页面顶部状态变为绿色「已连接 · 串口」，随后显示实时数值、趋势曲线与原始数据日志。

## 二、断开行为（关键）

平台区分**三种状态**，由 `config.json` 的 `stalePolicy` 控制停采后的行为（默认 `keep`，契合作业「停采后保留旧时间、提示未更新」要求）：

| 状态 | 触发 | 页面表现 |
|---|---|---|
| **实时**(live) | 持续收到真实数据 | 绿色「已连接」，数值与曲线实时刷新 |
| **停采保留**(stale) | 收到过数据但超过 `staleAfterMs`（默认 5s）无新数据 | 黄色「已停采 · 保留末次数据」+「未更新」徽章，**保留最后一次真实值与旧时间** |
| **离线**(cleared) | 串口 `close`（物理拔线）/ 手动「释放串口」 | 立即清空全部数值与曲线，横幅提示「未检测到开发板」，**无任何模拟数据** |

> `stalePolicy: 'clear'` 时，停采超过 `offlineAfterMs`（默认 15s）会进一步清空（满足"拔线即无数据"的原始要求）。物理拔线/手动释放**在任何策略下都立即清空**。

| 情况 | 页面表现 |
|---|---|
| 拔掉 USB（串口 close） | 立即清空全部数值与曲线，横幅提示「未检测到开发板」 |
| 驱动未上报拔线 | 超过 `offlineAfterMs`（默认 15s）无任何数据 → 判定设备已移除，同样清空 |
| 上报非 JSON / 无数值 | 只记入「原始数据」日志，**不作为数据显示** |

离线时所有卡片显示占位符，重新插上开发板后自动重连并恢复显示。

## 三、目录结构

```
imu-monitor/                    # ← 本项目即一个自包含文件夹，所有文件都在此目录内
├── server.js                 # 后端：串口管理 + HTTP + WebSocket 推送 + NDJSON 落盘
├── config.json               # 配置文件（端口、波特率、超时、字段单位与中文名）
├── README.md                 # 本文件：运行/接线/验证说明
├── ASSIGNMENT.md             # 课程作业提交说明（分工/单位时间核对/风险/部署/一人一记录）
├── package.json
├── start.bat                 # 一键启动（双击即可）
├── .gitignore                # 排除构建产物 / 依赖 / 运行时数据
├── scripts/
│   ├── idfwrap.py            # ESP-IDF 构建/烧录封装（自动注入工具链环境）
│   ├── set_wifi.py           # 一键切换板端 WiFi 配置（自动检测本机 IP，写入 gitignore 的本地文件）
│   ├── deploy-vps.ps1        # Windows Server VPS 一键部署（开机自启任务 + 防火墙 + 探活）
│   ├── audit-unused.js       # 代码审计：未使用的函数/常量、空 catch、注释掉的死代码（只读）
│   ├── audit-api.js          # 代码审计：前后端接口交叉核对，找潜在 404（只读）
│   └── audit-dup.js          # 代码审计：重复函数体 / ≥85% 相似函数（只读）
├── docs/
│   ├── vps-deploy.md         # VPS 部署手册（Windows Server，含编译环境坑与排查表）
│   ├── week2-remote-collect.md  # 第 2 周：远程采集协议、状态图、时序图、实测记录
│   ├── week3-button-feedback.md # 第 3 周：按键触发与物理反馈闭环（协议/状态图/时序图/实测）
│   ├── week4-nl-assistant.md    # 第 4 周：自然语言查询与请求采集（受限工具 + 诚实性回复）
│   ├── week4-test-guide.md      # 第 4 周：LLM 配置与验收步骤
│   ├── week5-voice.md           # 第 5 周：按键录音 → 上传 → 浏览器识别与播报（含 I2S 交错缺陷复盘）
│   ├── week6-voice.md           # 第 6 周：澄清上下文、任务取消、迟到结果隔离、时序测量
│   ├── week3-flash-evidence.txt # 第 3 周烧录留存证据
│   ├── code-issues-review.md    # 代码问题评审记录
│   ├── course-weeks-review.md   # 课程周次对照检查
│   ├── ui-concept.html          # UI 设计原型 A：克制极简 + 像素材质
│   ├── ui-concept-pixel.html    # UI 设计原型 B：纯像素抖动风（Fusion Pixel 点阵中文）
│   └── *.png                    # 界面截图（help-page / week4-ask-page）
├── data/                     # NDJSON 持久化（运行后生成）：records.ndjson 采样、help.ndjson 求助事件
├── recordings/               # 录制导出的 CSV（运行后生成）
├── public/
│   ├── index.html            # 监控页面（分页：实时监控 / 远程采集 / 教学求助 / 记录与设备 / 语音 / LLM 配置）
│   ├── style.css             # 全部样式（CSS 变量 token 体系 + 浅色/深色双主题）
│   └── app.js                # WebSocket 接收、卡片渲染、Canvas 绘制（含滑动平均）、记录查询、分页路由、主题切换
├── firmware/
│   ├── s3eye_imu_idf/        # ★ 当前使用：ESP-IDF 工程（QMA7981 三轴 + 10Hz 上报 + 校准）
│   │   ├── CMakeLists.txt
│   │   ├── sdkconfig.defaults
│   │   ├── tools/
│   │   │   └── gen_font.py   # LCD 点阵字模生成脚本（输出 lcd_font.h + 预览图）
│   │   └── main/
│   │       ├── main.c        # 主程序：IMU / JSON 组帧 / USB-CDC + WiFi 上报 / 按键 / LED / LCD
│   │       ├── voice_record.c # 第 5 周：BOOT 键录音 → I2S 去交错 → WAV → 上传
│   │       ├── lcd_font.h    # 自动生成的点阵字模（中文 32×32 × 25 字 + ASCII 8×16）
│   │       └── app_config.h  # ★ 唯一需要改的配置：WiFi 凭据 / 服务器 IP / 设备 ID
│   ├── esp32_monitor.ino       # （旧）Arduino USB 串口版草稿
│   ├── esp32_monitor_wifi.ino  # （旧）Arduino 通用 WiFi 版草稿
│   └── s3eye_imu_wifi/          # （旧）Arduino S3-EYE 专用草稿
│       └── s3eye_imu_wifi.ino
└── test/
    ├── run-all.js            # ★ 全套测试编排器（npm test 入口，自动分配隔离端口）
    ├── .test-config.json     # 测试隔离配置夹具（autoDetect:false）—— 必须提交
    ├── .test-nl-config.json  # NL 测试夹具 —— 必须提交
    ├── theme-contract-test.js # 前端主题变量契约：app.js 读取的 CSS 变量三套主题都要有（静态，0.1s）
    ├── isolation-contract-test.js # 测试隔离契约：每个自建 server 的测试都必须隔离 DATA_DIR（静态）
    ├── help-history-ui-test.js # 求助历史展示契约：事件名映射完整、元素 id 一致（静态）
    ├── cam-ack-contract-test.js # 摄像头回执契约：/api/cam 等板端 ack、no_camera 如实上报、前端 errno 翻译与重试按钮（静态）
    ├── serial-forensics.js   # 硬件在环：被动串口取证（复位/崩溃特征，只读）
    ├── backoff-hil.js        # 硬件在环：退避行为回归（需先停服务端）
    ├── firmware-backoff-test.js # 硬件在环：帧率与重启检查（需服务端在跑）
    ├── upload-block-forensics.js # 硬件在环：上传阻塞对帧率的影响量化
    ├── cam-repro.js          # 硬件在环：摄像头推流复现（含重启检测）
    ├── acceptance-test.js    # 全链路验收：固件帧→落盘→页面→停采（隔离端口 8096）
    ├── e2e-test.js           # 链路自检：空状态 / 上报解析 / 停采保留 / 断开清空（默认自建隔离实例，8090-8099 内挑空闲端口；连生产须显式 E2E_PORT=8080 或 --production）
    ├── storage-test.js       # 持久化 + 查询 + 停采保留（隔离端口 8099）
    ├── p0-dedup-test.js      # 请求去重/幂等（隔离端口 8097）
    ├── verify-test.js        # 本组身份校验：device ↔ expectedDeviceId（隔离端口 8095）
    ├── feature-test.js       # 诊断接口 / 录制导出 / CSV（隔离端口 8093）
    ├── parse-test.js         # 通用解析：JSON / 键值 / 中文键（隔离端口 8094）
    ├── ws-test.js            # WebSocket sample/stale/cleared 推送结构（端口动态挑，8090-8099 内空闲）
    ├── help-test.js          # 第 3 周：教学求助闭环（隔离端口 8097）
    ├── help-persist-test.js  # 第 3 周：求助事件落盘与启动回读（隔离端口 8092）
    ├── nl-test.js            # 第 4 周：意图解析与诚实性回复（端口动态挑，8090-8099 内空闲）
    ├── nl-config-test.js     # 第 4 周：LLM 配置增删改查与降级（隔离端口 8095）
    ├── handleline-guard-test.js # 空帧守卫：只含元数据的帧不落盘（隔离端口 8091）
    ├── voice-test.js         # 第 5 周：语音链路接口契约 + 合成 WAV（隔离端口 8090）
    ├── voice-layout-contract-test.js # 第 5 周：WAV 数据布局静态契约（去交错）
    ├── voice-longpress-test.js # 第 5 周：长按 2 秒录音的静态契约（按下不录、短按松手不录、录音中按键即停）
    ├── voice-mic-preflight-test.js   # 第 5 周：识别前麦克风自检（无录音设备须如实说明，不得说成"权限被拒"）
    ├── voice-asr-test.js     # 第 5 周：服务端转写接口（URL 归一化/失败分类/未启用时零外发）
    ├── command-ack-test.js   # 第 5 周：命令下发与板端 ack 的区分（accepted/busy/timeout/channel_unavailable/mock，端口 8090-8099 内自选空闲）
    ├── voice-link-contract-test.js # 链路自检面板静态契约（板端在线/上传通道/板端 WiFi/最近一次录音）
    ├── voice-stale-test.js   # 旧语音快照超过 10 分钟按历史渲染，不再冒充当前状态
    ├── firmware-wifi-skip-test.js # 固件静态契约：WiFi 未连不刷屏、upload_skip 上报、断线指数退避
    ├── voice-serial-upload-test.js # 录音 WAV 走 USB 串口回传（组装器行为 11 项 + 契约 12 项）
    ├── voice-local-asr-test.js # 本机离线识别（Windows System.Speech，不联网不上传）：真识别 + 静音不瞎猜 + 接线契约
    ├── voice-vosk-asr-test.js # 本机离线识别（Vosk 中文模型，首选引擎）：真识别 + 静音不瞎猜 + 引擎优先序契约
    ├── voice-asr-fallback-test.js # 云端转写失败自动回退本机（429 场景回退出文字、两边都空时如实报错、开关可关）
    ├── voice-cancel-test.js # 第 6 周：取消链路（迟到结果丢弃）、澄清上下文、request_id 防覆盖、时序采集
    ├── voice-hero-contract-test.js # 语音页决策卡与大字数文字卡契约 + 指示灯四档图案与心跳契约
    ├── voice-hil.js          # 第 5 周：真机端到端，录音 → 上传 → 独立复核电平（需硬件）
    ├── probe-voice-stop.js   # 第 5 周：真机探针，连续多轮 start/stop 稳定性（需硬件）
    ├── fps-baseline-test.js  # 帧率基线回归：相邻帧间隔中位数超阈值即失败（需真机，不进编排器）
    ├── records-pollution-check.js # 真实 data/records.ndjson 污染取证（手动）
    ├── week4-verify.js       # 第 4 周：按设计直连 8080 现网验证
    └── listen.js COM4 25     # 原样监听某串口 N 秒，看板子在发什么（调试用，不参与断言）
```

> 所有文件均在本目录内；除 ESP-IDF 工具链（`C:\Espressif`）与本机 Node.js 外，
> 项目不依赖任何目录外资源。整体复制本文件夹即可迁移。

## 四、配置说明（config.json）

| 字段 | 默认 | 说明 |
|---|---|---|
| `httpPort` | 8080 | Web 服务端口 |
| `host` | 0.0.0.0 | 监听地址。默认 `0.0.0.0` 允许局域网设备（开发板）直接上报；仅本机调试可改为 `127.0.0.1` |
| `baudRate` | 115200 | 串口波特率，须与固件一致 |
| `portPath` | null | 指定串口（如 `COM3`）；`null` = 自动识别 |
| `autoDetect` | true | 自动扫描 ESP32（按 VID 打分：Espressif > CP210x > CH34x > FTDI） |
| `autoReconnect` | true | 断开后自动重连 |
| `staleAfterMs` | 5000 | 超过此时间无数据 → 标记「设备无数据」 |
| `offlineAfterMs` | 15000 | 超过此时间无数据 → 判定设备已移除并清空 |
| `wifiTimeoutMs` | 8000 | WiFi 上报心跳超时（预留，停采阈值统一用 `staleAfterMs`） |
| `commandAckTimeoutMs` | 1800 | 下发命令后等板端 ack 的时长；超时未收到回执判 `timeout`（不报成功）。可用环境变量 `COMMAND_ACK_TIMEOUT_MS` 覆盖 |
| `stalePolicy` | `keep` | 停采策略：`keep`=保留末次数据与旧时间并提示"未更新"（作业默认）；`clear`=超时后清空 |
| `expectedDeviceId` | null | **本组设备身份校验**：设为固件里的 `DEVICE_ID` 后，平台标记每帧数据是否来自本组（前端显示 ✓本组/⚠非本组），避免邻组数据混显 |
| `storageEnabled` | true | 是否把每帧真实采样落盘为 NDJSON（`data/records.ndjson`）。求助事件单独写 `data/help.ndjson`（只追加不滚动） |
| `storageMaxMb` | 32 | 单记录文件超过该大小自动滚动归档 |
| `fieldUnits` / `fieldLabels` | — | 字段单位与中文显示名映射 |

修改后重启服务生效（也可通过 `POST /api/config` 热更新部分字段）。

**环境变量**（部署 VPS 时常用，覆盖配置里的端口/监听）：`PORT=8080`、`HOST=0.0.0.0`（允许局域网/外网访问）、`COMMAND_ACK_TIMEOUT_MS=1800`（命令 ack 等待时长）。

## 五、接入自己的传感器

固件只需保证每隔一段时间向串口 `print` 一行 JSON：

```cpp
Serial.println("{\"temperature\":26.5,\"humidity\":58.2,\"soil\":1890}");
```

页面会**自动识别所有数值字段**并生成卡片与曲线，无需改前端。
若字段名不在 `config.json` 的 `fieldLabels` 中，会按原始 key 显示（可自行补映射）。

### 5.1 已有固件、不想重烧？用通用解析

平台不只认 JSON。`config.json` 里的 `parseMode` 控制解析策略：

| parseMode | 支持 |
|---|---|
| `auto`（默认） | JSON，以及 `键=值` / `键: 值` 形式 |
| `json` | 只认 JSON |
| `kv` | 只认 `键=值` / `键: 值` |
| `csv` | 纯数字序列，按 `ch1…chN` 命名（可能把日志里的数字误当数据，慎用） |

以下格式都能直接出卡片和曲线：

```
Temp=25.3,Hum=60.1
Temp: 25.3 C  Hum: 60.1 %
temperature:26.5 humidity:58.2
温度: 26.5 湿度: 58.2
```

必须是"有标签"的键值形式；`[info] connected in 1234 ms`、`Time: 12:34:56` 这类不会被误当成传感器值（已有测试覆盖）。

## 六、HTTP 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/state` | 当前连接状态与最新字段 |
| GET | `/api/ports` | 可用串口列表 |
| POST | `/api/connect` | `{portPath, baudRate, autoDetect}` 连接设备 |
| POST | `/api/disconnect` | 断开 |
| GET/POST | `/api/config` | 读写配置 |
| GET | `/api/diag` | 诊断信息：串口列表、开关状态、字节数、报文统计、排查建议 |
| POST | `/api/probe` | `{portPath, ms}` 波特率探测，返回每个波特率收到的字节与样例 |
| POST | `/api/record` | `{action:'start'\|'stop'}` 录制真实数据；`stop` 返回 CSV 文件名 |
| GET | `/api/record/download?file=` | 下载录制好的 CSV |
| POST | `/api/data` | WiFi 上报入口（ESP32 或其他设备推送 JSON，支持 `device`/`mac`/`ts`/`iso` 元数据） |
| GET | `/api/records?device=&limit=&since=&until=` | 查询 VPS 落盘的真实记录（一帧观测一条） |
| GET | `/api/devices` | 列出所有出现过的设备（计数、首次/末次出现） |
| GET | `/api/records.csv?device=&limit=` | 导出原始记录为 CSV（BOM） |
| POST | `/api/collect` | **远程采集**：创建一次采集请求并下发到开发板，返回 `request_id` |
| GET | `/api/collect` | **远程采集**：最近请求列表（页面刷新后恢复显示）+ 通道状态 + `mockDevice` |
| GET | `/api/collect/:id` | **远程采集**：查询单个请求的完整状态 |
| POST | `/api/report` | **周期上报开关**：`{action:'pause'\|'resume'}`（命令通道保持可用） |
| GET | `/api/help` | **教学求助**：当前求助状态 + 命令通道状态 |
| POST | `/api/help` | **教学求助**：`{action:'ack'\|'cancel'\|'reset'}` 查看者回应 / 取消 / 复位 |
| GET | `/api/cmd?device=` | **下行命令轮询（WiFi 通道）**：开发板定期来取待执行命令；无命令返回 `{}` |
| WS | `/ws` | 实时推送 `sample` / `status` / `raw` / `cleared` / `stale` / `hello` / `collect` / `help` |

## 六之一、ESP32-S3-EYE 专项说明

ESP32-S3-EYE（含 SUB_V1.1 子板）有三个与其他板子不同的关键点：

**1. 没有 USB-UART 桥接芯片**
通信完全靠 ESP32-S3 内置 USB Serial/JTAG（GPIO19/20）。所以 COM 口的 VID 一定是 `303A`，**这是唯一通道，没有第二个串口可选**。

**2. 所有 GPIO 都已被占用**
摄像头 OV2640、1.3" LCD（SPI）、I2S 数字麦克风、MicroSD、QMA7981 加速度计（I2C）、6 个按键已占满全部 GPIO，官方文档明确写明 *"all GPIOs ... have already been used"*。
→ **外接 ADC 传感器在这块板上不可行**。可用的是芯片内部数据源：`temperatureRead()`（内部温度）、`ESP.getFreeHeap()`、`millis()`；若要用加速度计/麦克风需自行驱动其总线。

**3. 出厂固件是 ESP-IDF + ESP-WHO，console 可能不在 USB 口**
ESP-IDF 默认把 console 输出到 UART0；只有 menuconfig 里设为 `CONFIG_ESP_CONSOLE_USB_SERIAL_JTAG` 才会走 USB 口。**出厂固件若未在 USB 口输出，平台必然收不到任何字节** —— 这与平台无关。

**判定方法**：平台连接状态下按一下板上的 **RST** 键，看页面「原始数据」里有没有 ESP-IDF 启动日志。
- 有日志 → console 在 USB 口，把日志贴出来，我按它的实际格式配置解析
- 完全没有 → console 在 UART0，不重新烧录就无法从这个口取到数据

**烧录恢复方法**（此板无桥接芯片，程序跑飞时）：按住 **BOOT** → 按一下 **RST** → 松开 RST → 再松开 BOOT，进入 Firmware Download 模式。

## 六之二、ESP32-S3 专项说明

S3 用的是**原生 USB Serial/JTAG 口**（VID 303A / PID 1001），不是外挂的 CH340/CP210x。由此带来三点必须注意：

**1. 必须开启 USB CDC On Boot**
`工具 → USB CDC On Boot: Enabled`。不开的话 `Serial` 会被映射到 GPIO 的 TX/RX 引脚，USB 口上一个字节都收不到 —— 这是"插着板子却完全没数据"的最常见原因。开启后重新烧录并按 RESET。

**2. 波特率对它是无意义的**
USB CDC 是虚拟串口，115200 还是 921600 都一样。所以"波特率探测全 0"不等于波特率不对，而是固件没输出到这个口。

**3. 烧录前必须释放串口**
Windows 的串口是独占的。平台正占着 COM4 时，Arduino IDE 打不开它。流程：

```
平台点「释放串口」→ Arduino IDE 上传固件 → 平台点「连接设备」
```

**看不到数据时的自检顺序：**
1. 页面点「诊断」→ 看 `bytesReceived`
2. 是 0 → 先点「释放串口」，再用 Arduino IDE 打开串口监视器看有没有 `chip=ESP32-S3` 之类的启动横幅
3. 串口监视器有输出、平台没有 → 检查是不是忘了关串口监视器（它会独占串口）
4. 串口监视器也没输出 → USB CDC On Boot 没开，或固件没烧进去

## 六之三、远程采集（第 2 周）

Web 页「**远程采集**」标签页可向开发板**下发一次立即采集命令**，并追踪这条请求的执行结果。

### 为什么能证明是「新采集」

页面**不读数据库的最后一条**当结果，只认**带本次 `request_id` 的观测**——
数据库里的旧记录根本没有这个 id，物理上无法冒充。四条证据：

1. **`request_id` 回环**：服务端生成 → 下发 → 板端原样回传
2. **板端 `seq` 严格递增**：证明是新采样，不是重发旧帧
3. **时间先后**：观测到达时刻晚于命令下发时刻
4. **页面只认 id**：超时则明确显示「本次没有收到新观测」，**绝不回退显示旧值**

界面上 1~3 会逐条打勾展示。

### 协议（叠加在现有串口之上，未改底层）

```jsonc
// 下行
{"cmd":"collect_once","request_id":"req-..."}
{"cmd":"pause"} / {"cmd":"resume"} / {"cmd":"ping"}
// 上行
{"type":"ack","request_id":"req-...","seq":926,"status":"received"}
{"device":"...","seq":927,"request_id":"req-...","acc_x_g":...}   // 观测 = 数据帧 + request_id
```

> 观测帧就是普通数据帧多带一个 `request_id`，落盘/展示/历史查询全部复用，无需新增解析分支。

### 状态机

`已提交 → 已下发 → 设备已接收 → 完成`，异常分支 `超时` / `失败`。
**超时 ≠ 硬件故障**，也不代表旧值有效。

### 当堂验证（一键复现）

1. 点「**暂停周期上报**」→ 曲线停止刷新，命令通道保持
2. 保持暂停，点「**采集一次最新数据**」→ 应收到**新观测**（带 `request_id`，seq 递增）
3. 改变开发板姿态后再次采集 → 数值随姿态变化
4. 关闭/断开设备后采集 → 等待后**超时**，观测区为空
5. 连续点击多次 → 每次独立 `request_id`，各自采样

### 模拟模式（无板联调）

`config.json` 里 `mockDevice: true` 可让服务端自答回执与观测。
**所有模拟结果都带 `simulated` 标记**，界面显示红色「模拟」徽章，绝不冒充实物命令。

> 完整说明（含状态图、时序图、实测记录）见 [`docs/week2-remote-collect.md`](docs/week2-remote-collect.md)。

## 六之四、教学求助（第 3 周）

Web 页「**教学求助**」标签页与开发板上的**功能按键 + LED + 屏幕**组成一个物理反馈闭环。

### 三种反馈，三层含义

| 阶段 | 谁看到 | 形式 | 依赖网络？ |
|------|--------|------|-----------|
| ① 本地确认 | 佩戴者 | 板端 **LED 快闪** + 屏幕「求助已发送」 | ❌ 不依赖 |
| ② 远端接收 | 查看者 | 网页出现求助 + 导航红点 | ✅ |
| ③ 查看者回应 | 双方 | 网页点「我已收到」→ 板端 **LED 慢闪** + 屏幕「对方已收到」 | ✅ |

### 两条硬指标（当堂验证）

1. **断开外网后，本地仍能确认按键已触发** —— 板端 LED/屏幕在按下瞬间变化，上报失败不影响它们。
2. **无远端接收证据时，绝不显示「对方已收到」** ——
   - 服务端只有真正收到板端求助事件才把状态置为 `received`；
   - 网页只有**命令确实写出串口**才显示"回应已下发"；
   - 板端**只有收到 `viewer_ack` 命令**才显示「对方已收到」，并回执 `ack_shown` 供网页确认。

### 硬件（ESP32-S3-EYE v2.2 官方资料）

| 用途 | 引脚 | 约束 |
|------|------|------|
| 功能按键（ADC 电阻分压） | GPIO1 (ADC1_CH0) | 上电自适应校准阈值 |
| Module Power LED | **GPIO3** | ★ **必须开漏输出**，拉高会烧 LED |
| LCD 1.3" 240×240 ST7789 | PCLK=21 / MOSI=47 / DC=43 / CS=44 / 背光=48 | SPI3 |
| 蜂鸣器 | **板载没有** | 实体反馈用 LED + 屏幕实现 |

### 协议

```jsonc
// 上行（板端 → 服务端，复用数据帧同一条链路）
{"type":"help","event":"request","help_id":"help-...","device":"...","seq":130,...}
{"type":"help","event":"cancel","help_id":"help-...",...}
// 下行（服务端 → 板端）
{"cmd":"viewer_ack","request_id":"help-..."}
{"cmd":"help_cancel","request_id":"help-..."}
// 板端回执
{"type":"ack","request_id":"help-...","status":"ack_shown"}
```

### 界面

- 导航「教学求助」上的**红点**：有待回应的求助时提示
- 三个按钮：**我已收到** / **取消求助** / **清除记录**
- **状态时间线** + **证据链**（本地反馈 / 服务端接收时刻 / 板端时间偏差 / 命令是否送达 / 板端是否回执）

> 完整说明（含板端与服务端状态图、时序图、实测记录、迁移说明）见
> [`docs/week3-button-feedback.md`](docs/week3-button-feedback.md)。

## 六之五、WiFi 下行通道（拔掉 USB 也能下发命令）

开发板是**纯 HTTP 客户端**——只会主动往服务端 POST，服务端连不上它。
所以下行（服务端 → 板）原本只能走 USB 串口，**拔掉 USB 后「远程采集」和「求助回应」就送不到板子**。

现在补上了第二条下行通道：**板端定期来取命令**。

```
板端每 400ms：GET http://<服务器>:8080/api/cmd?device=S3EYE-GROUP01
   → 有命令返回该命令（如 {"cmd":"collect_once","request_id":"..."}）
   → 没有返回 {}
板端取到后走与串口命令【完全相同】的处理逻辑，回执照旧经上行回传
```

### 两条下行通道如何共存

| 情况 | 走哪条 | 说明 |
|------|--------|------|
| 串口已连接 | **USB 串口**（优先） | 低延迟；队列为空，板端来取只会拿到 `{}` |
| 串口未连接、板端在轮询 | **WiFi 轮询** | 延迟约 400ms |
| 两者都不可用 | 命令**入队等待** | 15 秒内板端上线就能取走；否则作废，请求按超时处理 |

**不会重复执行**：串口在线时服务端只写串口、不写队列，板端来取永远是空的。

### 诚实性保证（不变）

- 命令**入队 ≠ 已送达**。只有「串口写出成功」或「板端确实在轮询」才算可送达；
- 否则如实提示"尚未送达设备"，**绝不声称对方已收到**；
- 板端回执 `ack_shown` 回来后，才把 `ack_delivered` 置为 true。

### 要真正用起来，需要两件事

1. **填 WiFi 凭据**：一条命令搞定（会自动检测本机 IP 并写入被 `.gitignore` 忽略的
   `app_config.local.h`，密码不会进仓库）：

   ```bash
   # 只写配置
   npm run wifi:set -- --ssid "你的热点名"

   # 指定服务器 IP（多网卡时）
   npm run wifi:set -- --ssid "你的热点名" --pass "密码" --host 192.168.137.1

   # 写完直接编译并烧录
   npm run wifi:set -- --ssid "你的热点名" --flash
   ```

   也可以手工：复制 `app_config.local.h.example` 为 `app_config.local.h` 再填。

2. **放行防火墙**：服务器电脑允许 8080 入站（仅需一次，需管理员权限）：

   ```
   netsh advfirewall firewall add rule name="IMU Monitor 8080 LocalSubnet" dir=in action=allow protocol=TCP localport=8080 remoteip=localsubnet profile=any
   ```

> ⚠️ **ESP32-S3 只支持 2.4GHz**。若目标热点只广播 5GHz，板子扫不到它。
> 烧录后看开机扫描日志：目标 SSID 会标 `★ 目标`；若提示"未在 2.4GHz 发现"，
> 说明该热点是 5GHz-only，需要改用 2.4GHz 的热点（手机热点注意开"最大兼容性"）。

改完就可以**拔掉 USB 线**，完整跑通「实时数据 + 远程采集 + 教学求助」闭环。
`APP_SERVER_HOST` 填服务器电脑的局域网 IP；轮询间隔由 `CMD_POLL_INTERVAL_MS` 控制（默认 400ms）。

> 点「诊断」按钮可查看下行状态：`downlink: {serial, wifiPolling, queued, sentViaSerial, sentViaWifi}`。

### 板端自带诊断命令（现场排查用，无需重烧固件）

直接向板子发命令即可（串口或 WiFi 轮询通道都行）：

```jsonc
{"cmd":"wifi_status","request_id":"x"}   // 问清当前 WiFi 状态
{"cmd":"wifi_scan","request_id":"x"}     // 重扫 2.4GHz 并打印可见 AP（短暂断开后自动重连）
```

`wifi_status` 回执示例与含义：

| 回执 | 含义 |
|------|------|
| `linked=1 ip=10.1.41.x rssi=-28 up=12 fail=0` | 一切正常 |
| `linked=1 ip=- rssi=-28 up=0 fail=0` | **已关联但拿不到 IP** → 问题在 AP/网络侧（DHCP 未响应），与 SSID/密码无关 |
| `linked=0 ip=- ...` | 没关联上 → SSID/密码错，或该热点只在 5GHz 广播 |

> 这两条命令是排查"连上了却传不出去"时最有效的第一步——先分清是**关联失败**还是 **DHCP 失败**，两者排查方向完全不同。

## 六之六、语音（第 5 周）

Web 页「**语音**」标签页让佩戴者**按 BOOT 键说一句话**，查看者能读到这句话的内容。

```
板端 MEMS 麦克风（I2S）→ WAV 16kHz/16bit/单声道 → WiFi 上传 → 服务端落盘
   → 浏览器 Web Speech API 识别成文字 → 复用第 4 周 /api/nl → speechSynthesis 播报
```

### 分工是硬约束，不是选择

| 环节 | 位置 | 原因 |
|------|------|------|
| 录音 | **板端** | 板子才有麦克风 |
| 识别 | **浏览器** | 板端没有算力跑 ASR，也没有联网 ASR 的额度 |
| 落盘 | **服务端** | 唯一长期存储 |
| 播报 | **浏览器** | ★ 本板 `BSP_CAPS_AUDIO_SPEAKER = 0`，**物理上没有扬声器** |

★ **任何「板端播报」的实现都是假的**。验收时必须写清这一点，否则等于伪造能力。

### 链路阶段

`idle → recorded → transcribed → task_running → task_done → spoken`，失败分支为
`silent`（没检测到语音）/ `asr_failed`（浏览器没识别出内容）/ `timeout`（链路超时）。

- 每个阶段都能从 `GET /api/voice/state` 读到，`stage_text` 是给人看的中文说明
- **没有设备完成证据时绝不显示「已录到」**：`recorded` 之前不许出现采集成功字样
- 三类失败若前端没给 `reason`，服务端补一条中文原因；进入新阶段时清掉上一轮的失败原因

### 接口

| 方法 | 路径 | 用途 |
|------|------|------|
| POST | `/api/voice/audio` | 板端上传 WAV（校验 RIFF/WAVE，上限 1 MB） |
| GET | `/api/voice` | 全链状态快照 + 最近事件 |
| GET / POST | `/api/voice/state` | 读当前阶段 / 浏览器推进阶段 |
| GET | `/api/voice/audio/:id` | 回放 WAV |
| GET | `/api/voice/audio/:id/download` | 下载取证 |
| POST | `/api/voice/record` | 远程触发一次录音（等价按 BOOT 键）。**等板端 ack 后才回答**：`ok`/`accepted` 表示板端真的接受了，`dispatched` 只表示命令写出去了，`outcome` ∈ `accepted`/`busy`/`timeout`/`error`/`channel_unavailable`/`mock` |

### 当堂验证

```bash
node test/manual/voice-hil.js --speak    # 真机：录音 → 上传 → 独立复核 WAV 电平（需硬件）
node test/manual/probe-voice-stop.js 5 2 # 真机探针：5 轮 start → 2s → stop 的时长稳定性
node test/voice-test.js           # 112 项接口契约（隔离实例 + 合成 WAV，无需硬件）
node test/command-ack-test.js     # 95 项：命令 ack 通道（accepted/busy/timeout/mock，无需硬件）
```

`voice-hil.js` 会**自己重新下载 WAV 并解码算 RMS**，不信服务端自报——服务端说「录到声音」不算证据。

> `/api/voice/record` 的 `ok` 字段自第 5 周收尾起等于「板端已接受」，不再是「写进串口成功」。
> 板端忙（正在上传上一段录音）时会回 `ack(status=busy)`，此时接口返回 `ok=false` + `outcome=busy`，
> 而不是像以前那样报成功。超时默认 1800 ms，可用 `config.commandAckTimeoutMs` 或环境变量
> `COMMAND_ACK_TIMEOUT_MS` 覆盖；`GET /api/state` 的 `commandAck` 字段可查最近一次结局。

> ⚠ **边界：这条修复目前只在串口模式生效。**
> 服务端侧（等 ack 再定论）已修复并有 95 项断言守着，**但固件侧的回执上行还只有串口一条路**：
> 板端 `cmd_ack()` 原实现只有 `printf`，纯 WiFi 部署（插充电头 / 板子不连电脑）时没人在读串口，
> 回执被驱动丢弃 → 服务端等满超时 → 每条命令都判 `outcome=timeout`。
> 固件侧「双通道回执」（`printf` + 经 `ack_task` 走 `http_post` 上行）的代码**已改好但尚未烧录**
> （提交 `f76e0cd`，只做过编译验证：`s3eye_imu.bin` 0x10b2b0 字节、29% 余量、零警告）。
> **在烧录这个固件之前，纯 WiFi 部署仍会判 timeout**——即从「谎报成功」翻成「谎报失败」。
> 当前 8080 生产实例是 `transport=serial`，所以看不到这个问题，不能据此认为已经全好。
> 真机验证（断开 USB、纯 WiFi 上报状态下 `POST /api/voice/record`，预期
> `outcome=accepted` + `ack_status` 非空 + `waited_ms < 1800`，且串口日志出现
> 「回执 WiFi 上行已恢复」）**尚未进行**，不计入已验证。

> 完整说明（含真机暴露的 I2S 交错缺陷取证与修复、失败分支表、迁移判据）见
> [`docs/week5-voice.md`](docs/week5-voice.md)。

## 七、排查：板子插上了但没数据

页面上有两个按钮专门解决这个问题：

- **诊断**：列出所有串口及其 VID/score、当前串口是否打开、已收字节数、报文统计（总/有效/无效），并直接给出排查建议。
- **波特率探测**：对该串口依次用 9600 → 921600 各监听 1.5 秒，报告哪个波特率能收到数据、收到什么内容，并自动把建议波特率填回下拉框。

常见结论：

| 现象 | 含义 |
|---|---|
| 找不到 score > 0 的串口 | 数据线是纯充电线，或驱动未装（CH340/CP210x） |
| 串口打开但 0 字节 | 波特率不对，或程序没在用 `Serial.println()` |
| 所有波特率都 0 字节 | 板子没烧程序 / 程序无串口输出 / S3、C3 需开启 `USB CDC On Boot` / 板子在下载模式 |
| 有字节但 0 行有效 JSON | 输出不是以 `{` 开头的 JSON，或没换行 |
| 串口是 VID 303A（原生 USB Serial/JTAG） | **波特率对它无意义**，扫波特率没用。收不到数据 = 固件没输出到该口：Arduino IDE 里把 **USB CDC On Boot 设为 Enabled** 后重新烧录，再按 RESET |

> 判断方法：诊断里若某个串口 `vid=303A score=100`，说明是 ESP32-S3/S2/C3/C6/H2 的**原生 USB 口**（虚拟串口，波特率无效）；若是 `1a86`(CH340) 或 `10c4`(CP210x)，则是外挂 USB 转串口芯片，波特率必须与固件一致。

> 注意：Arduino IDE 的**串口监视器**和**烧录器**都会独占串口，用本平台前请先关掉监视器；要烧录则先点平台的「释放串口」。

## 八、真实数据录制

点击 **开始记录** → 平台把设备实际上报的每一条采样记在内存里 → 点 **停止并下载** 导出 CSV（含 BOM，Excel 直接打开不乱码）。

- 只在设备真实上报时写入，**离线期间不产生任何行**
- 录制期间一条数据都没有 → 不生成文件
- 上限 20 万行，超出丢弃最早的

## 九、自检与代码审计

### 跑测试

全套 **64 个测试文件、1772 项断言**，一条命令：

```bash
npm test
```

编排器（`test/run-all.js`）会**自动给每个测试分配隔离端口与独立数据目录**，
所以**开发板插着、服务没起也能跑**，不会互相干扰。

> 关键前提：板子自 2026-09-28 起会 WiFi 常驻 POST 到 8080，**任何直连 8080 的测试都会被真实数据污染**。
> 因此**所有**测试都自建隔离实例（端口 8090-8099、独立 `DATA_DIR`），`e2e` 也不例外：
> 直接 `node test/e2e-test.js` 会在 8090-8099 内自选空闲端口起隔离实例，不依赖「生产服务是否在跑」这个环境前提。
> 只有**显式**指定 `E2E_PORT=8080` 或加 `--production` 才会去连生产实例 —— 那是明确的意图，不是默认行为。

按分组跑：

```bash
npm run test:unit          # 纯静态/解析，无需硬件，快（theme + parse + feature）
npm run test:integration   # 服务端链路（storage/p0/verify/ws/help/acceptance）
npm run test:nl            # 第 4 周自然语言模块（nl + nl-config）
node test/run-all.js e2e   # 只跑端到端
node test/manual/listen.js COM4 25   # 原样监听串口 25 秒，看板子到底在发什么（调试用，不算断言）
```

> 分组脚本只跑一部分；要跑全部 23 个文件请用 `npm test`（= `node test/run-all.js`）。

需真实开发板在线、**不在**编排器内，手动跑：

```bash
node test/manual/voice-hil.js            # 第 5 周真机端到端：录音 → 上传 → 独立复核 WAV 电平
node test/manual/voice-hil.js --speak    # 同上，并提示你对着板子说话
node test/manual/probe-voice-stop.js 5 2 # 真机探针：5 轮 start → 2s → stop 的时长稳定性
node test/manual/fps-baseline-test.js    # 帧率基线回归：相邻帧间隔中位数 > 250ms 即失败（只读 GET /api/state）
node test/manual/records-pollution-check.js before|after   # 真实 data/records.ndjson 污染取证
node test/manual/vision-live-check.js    # 第 8 周：真实板载快照 + 真实 glm-4v-flash 受控验证（需联网 + Key + .asr-venv）
node test/manual/week9-task-run.js       # 第 9 周：完整任务时间线（采集→不可用→主动询问→忽略→冷却→确认）
node test/manual/vision-cloud-demo.js    # 第 8 周：对给定图片真调 glm-4v-flash，打印 ok/low_score 对照（需 Key）
```

`fps-baseline-test.js` 默认打 8080 上的运行实例（要观察真实串口上的板子，自建隔离实例拿不到串口，只会永远 skip），
但**只发 `GET /api/state`**，不写数据、不注入合成帧。没有设备在线时它会明确打印「跳过 ≠ 通过」并以退出码 0 结束 ——
**跳过不等于通过**，别把它当绿灯。可用 `FPS_PORT` / `FPS_BASE` / `FPS_MAX_MEDIAN_MS` / `FPS_MIN_FRAMES` 覆盖默认值。

它量的是**上传帧率**（服务端实收），不是板端采样率 —— 纯 WiFi 上报时采样可以是 10 fps 而上传只有 0.47–2.2 fps。
两条判据并列：① 采集窗口内收到 ≥ 60 帧；② 中位间隔 ≤ 250 ms。**采集窗口跑满却凑不满 60 帧不是 skip 而是 fail**
（0.33 fps 时该来的帧没来，本身就是退化；旧实现把它当「样本不足」跳过，等于把最该报警的场景静默放过）。
4 个等量窗口各算中位数，有结论窗口里超标占比 ≥ 2/3 才判失败，避免恰好落在链路好的几十秒而假绿。

当前端口分配（改端口时注意别撞车）：`8090` voice ｜ `8091` handleline-guard ｜ `8092` help-persist
｜ `8093` feature ｜ `8094` parse ｜ `8095` verify+nl-config ｜ `8096` acceptance
｜ `8097` help+p0 ｜ `8099` storage+e2e ｜ `8080` 生产实例。
`8098` 已释放：`ws` 与 `nl` 不再写死端口，改在 `8090-8099` 内动态挑空闲端口（并发跑不会互抢）。
`command-ack` 同样不固定占端口：每次在 `8090-8099` 内探测一个当前空闲端口起实例。

### 硬件在环取证（排查固件行为时用）

下列脚本需要**真实开发板**，因此不并入 `npm test`（否则在没插板子的机器上必然失败）：

| 命令 | 用途 |
|---|---|
| `npm run forensics:serial` | 被动监听串口（只读、不发任何字节），高亮 `rst:0x` / `Guru Meditation` / `stack overflow` / `Brownout` 等复位与崩溃特征，并给出事件时间线 |
| `npm run forensics:upload` | 统计帧间隔分布，量化「上传阻塞」对帧率的影响（间隔 ≈3.0s 即撞上 `http_post` 的 `timeout_ms`） |
| `npm run forensics:cam` | 摄像头推流复现：检测 seq 归零（板子重启）并对比推流前后帧率 |
| `npm run test:firmware` | 板子在线时的帧率与重启检查（需服务端在跑） |
| `npm run test:backoff` | **退避行为回归测试**：先停服务端制造「不可达」，测板子是否按 10s 间隔退避而非每帧阻塞。判据用**中位帧间隔**（退避生效 ≈0.1s；失效 ≈3.0s） |

> `test:backoff` 会要求服务端**处于停止状态**（否则串口被独占、且上传成功不会触发退避），
> 且含 40s 预热 + 30s 采样，约需 80 秒。改固件退避逻辑后务必跑它。

### 跑代码审计

改动代码后建议执行，三个脚本都是**只读**，不改任何文件：

```bash
npm run audit
```

| 脚本 | 检查什么 |
|---|---|
| `scripts/audit-unused.js` | 定义了但从未调用的函数 / 常量；空 `catch`；注释掉的死代码块 |
| `scripts/audit-api.js` | **前后端接口交叉核对** —— 找出前端调用了但服务端没有的接口（潜在 404） |
| `scripts/audit-dup.js` | 重复函数体：完全相同 + 相似度 ≥85% 的拷贝粘贴 |

> `audit-api.js` 有个易踩的坑：前端大量用模板字符串拼接口（`` `/api/records?limit=${n}` ``），
> 只用 `fetch('...')` 正则会漏掉一大半，必须扫所有以 `/api/` 开头的字符串字面量。

### 已知的环境坑

- **不要用 `spawnSync` 从 managed node 目录启动 node 自身**，Windows 会 `EBUSY`（errno -4082），
  表现为「所有测试 0.0s 失败且无任何输出」，很容易误判成测试全挂。改用异步 `spawn`。
- `git ls-files --others` 对**空目录零输出**（git 不跟踪空目录）。清理项目时必须另跑
  `find . -type d -empty`，否则会漏掉外来工具创建的垃圾目录。

## 十、常见问题

**串口打不开 / 一直「未检测到开发板」**
- 确认 Arduino IDE 的串口监视器已关闭（串口被独占）
- 确认波特率与固件一致（默认 115200）
- 在页面串口下拉框手动选择端口

**页面一直显示「串口已打开 · 等待数据」**
- 固件未烧录或未运行；打开串口监视器看是否有 JSON 输出
- 开发板上的程序可能用了 `Serial.print` 但没换行——必须是 `println`

**数值字段显示为原始 key**
- 在 `config.json` 的 `fieldLabels` 里补上映射即可
