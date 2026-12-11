# 课程作业提交说明：ESP32 三轴传感器实时上云监控

> 适用场景：把一块开发板上**真实的三轴传感器（IMU）数据**，经网络上报到自己的 VPS/Web 平台，并在网页上展示、可回溯。
> 本说明对应作业要求：前 2 学时确定分工与采集，后 2 学时完成"最小接收+存储服务、查询接口、网页"，并在当堂用**一个已验证传感源**对照"采集值 ↔ VPS 原始记录 ↔ 页面变化"。

---

## 0. 教师要求 → 交付物对照表（提交即用）

| # | 教师要求 | 本项目交付物 / 证据 |
|---|---|---|
| 1 | 用智能体采集**一个真实传感源**并上报自己的 VPS/Web 平台并验证 | 板端 `firmware/s3eye_imu_idf/`（ESP-IDF 工程）：QMA7981 三轴 IMU 采集 + WiFi HTTP 上报 + USB 串口兜底；服务端 `/api/data` 接收 |
| 2 | 前 2 学时：分析 **板 / VPS / 浏览器** 分工 | 见 §1 三方分工图与表 |
| 3 | 基于**设备型号、实际接线、驱动参考**建立项目、编译、烧录、采集、**验证单位与时间** | §2 依据（ESP32-S3-EYE + QMA7981 @ I²C GPIO4/5，来自官方 BSP）；§3 单位与时间核对 |
| 4 | 后 2 学时：**最小接收 + 存储服务、查询接口、网页** | `server.js`（NDJSON 落盘 + `/api/records` + `/api/devices` + `/api/records.csv`）；`public/*` 网页 |
| 5 | 部署到**分配的 VPS 空间** | §5 部署入口（`HOST`/`PORT` 环境变量、`config.json`） |
| 6 | **修改板端上传逻辑** | 固件 `upload()` 定时 HTTP POST JSON 到 `/api/data`（含 device/mac/ts/iso + IMU 三轴） |
| 7 | 联调**数据/来源/时间**；显示**"无数据"和失败状态**；说明嵌入式调试过程 | 三态显示：实时 / 停采保留(未更新) / 离线清空；`expectedDeviceId` 来源校验；§3 时间核对 |
| 8 | 课前：智能体开发、工具链、Git、VPS 权限检查 | 依赖仅 `serialport` + `ws`（`npm install`）；无构建步骤 |
| 9 | 各组共享设备但用**独立标识与项目空间** | 固件 `DEVICE_ID` + 服务端 `expectedDeviceId`；VPS 记录按 `device_id` 隔离 |
| 10 | 当堂验证：操作一个**已验证传感源(IMU)**，对照**采集值 ↔ VPS 原始记录 ↔ 页面变化** | §3.3 一帧观测=一条记录；网页「VPS 原始记录」面板；`/api/records` |
| 11 | **停采后保留旧时间、提示"未更新"** | `stalePolicy:'keep'` + 前端「未更新」徽章（§2） |
| 12 | 核对数据来自**本组设备**；**页面未写死数值** | 前端「✓ 本组设备 / ⚠ 非本组」徽章；字段由数据驱动动态生成 |
| 13 | 提交：板端/服务端/网页代码 + **部署入口**；**一帧观测→一条记录**；**个人修改与运行说明** | 本目录全部代码；§0.1 个人必改项；§6 运行步骤；§8 提交清单 |
| 14 | 备用路径：**无 VPS 时用自己电脑当服务器** | §5：`HOST=0.0.0.0` 本机/局域网；VPS 故障时本地先跑通 |
| 15 | **USB 仅用于调试，不能冒充独立网络上传** | ✅ **已跑通**：板端 IP `10.1.41.123`，`/api/state` 的 `transport` 为 `wifi`。**证明方法**：`POST /api/disconnect` 释放串口（等价于拔 USB）后，`seq` 仍持续增长（实测 12 秒 +83 帧）。USB 仅用于烧录与串口日志。详见 §6.2 |
| 16 | **第 2 周**：实现 Web **远程采集指令**与**执行结果反馈** | 「远程采集」页 `#collect`：`POST /api/collect` 下发命令 → 板端 `collect_once` 立即采集并回传；状态机 `submitted→dispatched→acked→completed / timeout / failed` |
| 17 | 证明「**新采集**」而非页面重显**旧值** | `request_id` 回环 + 板端 `seq` 严格递增 + 到达时刻晚于下发 + **页面只认 request_id**；界面逐条打勾（§9） |
| 18 | 设计**目标设备、传感源、request_id、完成条件** | 目标设备 `S3EYE-GROUP01`；传感源 QMA7981 三轴加速度；`request_id` = `req-YYYYMMDD-HHMMSS-NNNN`；完成条件 = 收到带该 id 的观测**且 seq 递增** |
| 19 | 当堂验证：暂停周期上报、**保持命令通道**、改变设备状态后采集 | 「暂停周期上报」按钮 → 命令通道**独立保持**，采集仍返回新观测（§9.3 实测） |
| 20 | 测试**关机 / 重复点击**；超时**不判硬件故障** | 断开设备 → `timeout`（观测区为空，**不拿旧值冒充**）；连点 3 次 → 3 个独立 id 各自采样 |
| 21 | 提交：远程采集功能、请求—回执—新观测记录、**首版状态图** | §9 + [`docs/week2-remote-collect.md`](docs/week2-remote-collect.md)（含 mermaid 状态图与时序图） |
| 22 | **第 3 周**：在前两周工程中增加**按键发起教学求助测试消息** | 板端功能按键（ADC → GPIO1）触发 → 上报 `{"type":"help","event":"request"}`；网页新增「教学求助」页 `#help` |
| 23 | 讲解**本地确认 / VPS 接收 / 查看者回应**的区别，绘制流程并**明确取消** | §10.1 三层反馈表；「取消」= 佩戴者再次按键 或 查看者点「取消求助」 |
| 24 | 复用板端上传与 VPS 任务能力，增加**按键/触摸、屏幕/灯光/蜂鸣** | 按键=板载功能键（ADC）；灯光=**GPIO3 LED**（快闪/慢闪）；屏幕=1.3" ST7789（中文状态字）；**本板无蜂鸣器**，实体反馈由 LED+屏幕实现 |
| 25 | 实现**触发—本地反馈—远端显示—回应/取消** | 板端 `on_button_press()` 先本地反馈再上报 → 服务端 → 网页 → `viewer_ack` 回板端更新屏幕 |
| 26 | 当堂验证：**断开外网后，本地仍能确认按键已触发** | 本地反馈**先于**上报执行，网络失败不影响 LED/屏幕（§10.6 指标①） |
| 27 | 当堂验证：**无远端接收证据时不得显示「对方已收到」** | 服务端只有真收到求助才置 `received`；网页只有命令真写出串口才提示已下发；板端只有收到 `viewer_ack` 才显示并回执 `ack_shown`（§10.6 指标②） |
| 28 | 提交：双向交互工程新增**实体按键与反馈**、任务说明、走查及改进记录、**向个人项目迁移确认/取消机制** | §10 + [`docs/week3-button-feedback.md`](docs/week3-button-feedback.md)（含 §10.8 迁移说明） |
| 29 | **扩展（超出作业要求）**：调用板载摄像头并在 Web 端实时显示 | 「摄像头」页：OV2640 实时画面（MJPEG）+ 可调分辨率/画质/帧率 + 高清单张抓拍（可下载）。**复用既有上行链路**，因此串口与 WiFi 两种传输下都可用。详见 §11 |

---

## 0.1 提交前个人必改项（每人必做，改完即可运行）

**A. 板端固件** —— WiFi 密码**不要**写进 `app_config.h`（该文件会提交到仓库）。
复制模板，把真实值填进本地私密文件：

```bash
cd firmware/s3eye_imu_idf/main
cp app_config.local.h.example app_config.local.h
```

然后编辑 `app_config.local.h`（已被 `.gitignore` 忽略，不会提交）：

```c
#define APP_WIFI_SSID   "你的WiFi名称"      // ← 必须是 2.4GHz，ESP32-S3 不支持 5GHz
#define APP_WIFI_PASS   "你的WiFi密码"      // ← WiFi 密码
#define APP_SERVER_HOST "10.1.41.112"      // ← 运行 server.js 的电脑 IP（局域网内可达）
#define APP_SERVER_PORT 8080               // ← 与服务端端口一致
#define APP_DEVICE_ID   "S3EYE-GROUP01"    // ← 本组独立编号（各组必须不同）
```

> `app_config.h` 会自动 include 这个本地文件并覆盖默认占位符；
> 没有这个文件时用占位符编译（此时只能走 USB 串口）。

**B. 服务端** `config.json`：

```json
"expectedDeviceId": "S3EYE-GROUP01"   // ← 必须与固件 DEVICE_ID 完全相同（本组身份校验）
```

**C. 部署到 VPS**（或本机当服务器）：

```bash
# 本机 / 局域网（推荐先用这个跑通）
HOST=0.0.0.0 PORT=8080 npm start
# 或直接改 config.json 的 host / httpPort
```

> 关键点：`SERVER_HOST`（板端）指向运行 `server.js` 的机器 IP；该机器需与板子在同一局域网，或使用 VPS 公网 IP 并放行端口。**数据经 WiFi 独立网络上传，USB 只用于烧录/调试。**

---

## 1. 板 / VPS / 浏览器 三方分工

```
        ┌─────────────┐   WiFi HTTP    ┌──────────────────┐   WebSocket    ┌──────────────┐
        │  ESP32 开发板 │ ──POST /api/data──▶ │  服务端 (Node.js) │ ──实时推送────▶ │  浏览器网页  │
        │ (采集+上传)  │ ◀── 无需回传 ── │ 接收/落盘/查询   │ ◀──GET /api/*──── │ (展示+回溯)  │
        └─────────────┘                 └──────────────────┘                └──────────────┘
        采集方：QMA7981 IMU              中转+存储：NDJSON 落盘              展示方：三轴面板+
        来源必须真实                      一帧观测=一条记录                  VPS记录查询
```

| 角色 | 职责 | 关键产物 |
|---|---|---|
| **板端（ESP32）** | 读取 IMU、打时间戳、通过 WiFi 上传（并同步经 USB 串口输出 JSON 兜底） | `firmware/s3eye_imu_idf/main/main.c` + `app_config.h` |
| **服务端（VPS/本机）** | 接收上报、落盘为 NDJSON、提供查询接口与 WebSocket 推送 | `server.js`，`data/records.ndjson` |
| **浏览器（网页）** | 实时展示三轴加速度(g / m/s²)、来源设备、板端时间 vs 服务端时间、未更新提示、VPS 记录查询 | `public/index.html` `app.js` |

> 无 VPS 时：用自己电脑当服务器即可（本机 `127.0.0.1` 或局域网 `0.0.0.0`）。USB 仅用于**调试与烧录**，不能用来冒充"独立网络上传已验证"。

---

## 2. 设备型号与接线依据（不靠猜测）

本组设备：**ESP32-S3-EYE（SUB_V1.1）**。接线/驱动依据来自官方资料与板上 BSP 头文件，而非杜撰：

| 项目 | 结论 | 依据 |
|---|---|---|
| 三轴传感器 | **QMA7981** 加速度计，I²C 地址 `0x12` | 官方 BSP `BSP_CAPS_IMU` 虽为 0（未暴露驱动），但板上确有 QMA7981；固件先 `i2cScan()` 再按 ID 验证 |
| I²C 引脚 | **SDA = GPIO4，SCL = GPIO5** | `esp-bsp` 中 `BSP_I2C_SDA=GPIO_NUM_4`、`BSP_I2C_SCL=GPIO_NUM_5` |
| 器件 ID 校验 | 读寄存器 `0x00` 应为 `0xE7` | QMA7981 数据手册；固件 `imuInit()` 先验 ID 再启用 |
| 数据寄存器 | X=0x01, Y=0x03, Z=0x05；active 指令写 0x11=`0xC0` | QMA7981 数据手册 |
| 量程/精度 | 14bit 左对齐，默认 ±2g，满量程 `0x1FFF`(8191) | 由 `raw>>2` 还原，再折算 g 与 m/s² |

**重要前提**：ESP32-S3-EYE **没有 USB-UART 桥接芯片**，所有 GPIO 已被摄像头/LCD/麦克风/SD/按键占用，**不外接任何传感器**；三轴数据来自板载 QMA7981。若 IMU 不可用，固件退化为上传芯片内部温度（仍是真实来源），并在日志说明。

---

## 3. 单位与时间核对方法（当堂验证）

### 3.1 单位核对（静止水平放置）
- 理论上：Z 轴 ≈ **+1 g ≈ +9.8 m/s²**，X、Y ≈ 0。
- 固件同时上报 `acc_x_g / acc_x_ms2` 三种形式（raw / g / m/s²），网页三轴面板同屏显示 g 与 m/s²，可直接对照。
- 把板子平放、立起、翻转，观察 Z 与 X/Y 的 g 值变化是否合理（应随之改变，而非恒定或乱跳）。

### 3.2 时间核对（板端时间 vs 服务端接收时间）
- 板端用 NTP 对时，上传 `ts`（毫秒 UTC）+ `iso`（字符串）。
- 服务端记录 `recv_ts`（接收时刻）并算 `skew_ms = board_ts - recv_ts`。
- 网页"状态条"同时显示**板端时间**与**服务端收到时间**；VPS 记录表含"偏差ms"一列，正常情况下偏差应在几百毫秒内（局域网/本地更小）。
- 若 `skew_ms` 异常大（如几万 ms），说明板端未对时或时区/单位错误，需检查 NTP。

### 3.3 一帧观测 = 一条记录
- 每收到一帧真实数据，服务端**落盘一条 NDJSON**（含 `device_id`、`board_ts`、`recv_ts`、`fields`）。
- 网页"VPS 原始记录"面板、`/api/records`、`/api/records.csv` 均可查到；**帧数 = 记录数**，可据此核对"一个真实观测对应一条对应记录"。
- 停采后旧记录仍在，便于回看停采前一刻的数值。

---

## 4. 烧录风险与恢复（操作前必读）

> 用户特别强调：操作要考虑风险。以下每条都是真实会发生的后果。

1. **烧录会覆盖出厂固件（ESP-WHO）。** 这是不可逆的——出厂的相机/人脸演示固件将被本采集固件取代。务必确认你**确实要用这块板做采集**再烧。
2. **该板无 USB-UART 桥接芯片**，程序跑飞/串口打不开时，恢复方式不是插拔 USB，而是 **BOOT+RST 组合**：
   按住 **BOOT** → 按一下 **RST** → 松开 RST → 再松开 BOOT，进入 Firmware Download 模式，再用 Arduino IDE/esptool 烧录。
3. **GPIO3（Module Power LED）风险 —— 第 3 周起本固件会驱动它**：官方文档明确要求 GPIO3 **必须设为开漏输出（open-drain）**，软件**拉高会烧 LED**；V2.1 之前子板无 R83 限流电阻，风险更高（V2.2 已加 R83）。本固件 `led_init()` 已按 `GPIO_MODE_OUTPUT_OD` 配置，**点亮 = 输出低电平**。请勿改成推挽输出，也不要把它初始化为高电平。
4. **Windows 串口独占**：平台占用 COM 口时，Arduino IDE 无法打开。流程必须为：
   `网页点「释放串口」 → Arduino IDE 上传 → 网页点「连接设备」`。
   烧录前先释放，可避免"端口被占用"且无谓地反复重试。
5. **console 必须落在原生 USB（S3 原生 USB）**：本项目 `sdkconfig.defaults` 已设 `CONFIG_ESP_CONSOLE_USB_SERIAL_JTAG=y`，printf 走 USB CDC，USB 口即 COM4。若误设为 UART0，则 USB 口没有输出，平台读不到数据。
6. **备份**：如后续要恢复出厂演示固件，需提前保存/下载官方 `esp-who` 出厂镜像，本仓库不提供该镜像。

---

## 5. 部署入口

> ### ⚠ 部署状态：**VPS 待补**
>
> 本组暂无分配的 VPS 空间，**当前按课程「备用路径」以本机作为服务器部署**
> （板子经局域网 WiFi 上报，`transport=wifi` 已验证）。
>
> 按课程要求「VPS 故障可在本地服务定位，**明确部署待补**」，此处如实声明：
> **VPS 部署尚未完成，属待补项。**
>
> 部署方案已**完整就绪**，拿到 VPS 后照 `docs/vps-deploy.md` 执行即可上线：
> - `config.vps.json` —— VPS 专用配置（关闭串口自动探测）
> - `scripts/deploy-vps.ps1` —— 一键部署（安装依赖 + 注册开机自启 + 防火墙放行 + 探活）
> - `docs/vps-deploy.md` —— 完整手册（含 Windows Server 的编译环境坑与排查表）
>
> 上述脚本已在 Windows 上验证：`-Status` 分支可正常执行；
> `config.vps.json` 实测启动后 `portOpen=false`、WiFi 上行 `transport=wifi` 可用。

| 场景 | 做法 |
|---|---|
| 本机演示 | `npm start`，浏览器开 `http://localhost:8080` |
| 局域网 | `HOST=0.0.0.0 PORT=8080 npm start`（或改 `config.json` 的 `host`/`httpPort`），防火墙放行对应端口 |
| **VPS（待补）** | `.\scripts\deploy-vps.ps1` —— 见 `docs/vps-deploy.md`；用 `config.vps.json` 作配置 |
| 板端指向 | 改 `firmware/s3eye_imu_idf/main/app_config.local.h` 里的 `APP_SERVER_HOST` / `APP_SERVER_PORT` 为服务端 IP |
| 各组独立空间 | 改 `DEVICE_ID`（如 `S3EYE-GROUP01`），落盘记录按 `device_id` 区分，互不混淆 |
| 本组身份校验 | 服务端 `config.json` 的 `expectedDeviceId` 设为同一 `DEVICE_ID`；前端状态条实时显示「✓ 本组设备 / ⚠ 非本组设备」，可当场证明数据来自本组设备、页面未写死数值 |

> **核对数据来自本组设备**是作业的硬性要求。把板端 `DEVICE_ID` 与服务端 `expectedDeviceId` 设为同一字符串后，任何邻组推到同一 VPS 的数据都会被标记为「非本组」，既不会混显，也不会被丢弃（保留在 VPS 记录里且 `device_id` 可区分），便于当堂核对。

> 部署在 VPS 时，WiFi 固件的 `SERVER_HOST` 填 VPS 公网/内网 IP，`SERVER_PORT` 与服务端一致；若 VPS 失败，可先用本机 `0.0.0.0` 调试通过，再切 VPS。

### 5.1 下行通道：USB 与 WiFi 双路（开发板不必插在服务器电脑上）

服务端 → 开发板的命令（远程采集、求助回应、暂停上报）有两条通道：

| 情况 | 走哪条 | 说明 |
|------|--------|------|
| 串口已连接 | **USB 串口**（优先） | 低延迟；命令不进队列 |
| 串口未连接、板端在轮询 | **WiFi 轮询** | 板端每 `CMD_POLL_INTERVAL_MS`（默认 400ms）`GET /api/cmd` 取命令 |
| 两者都不可用 | 命令**入队 15 秒** | 板端上线即取走；否则作废并按超时处理 |

因此**开发板不需要插在服务器电脑上**——只要两者在同一个局域网：
上行用 `POST /api/data`，下行用 `GET /api/cmd`，闭环完整（实时数据 + 远程采集 + 教学求助）。

> 前提：`app_config.h` 填好 WiFi 凭据（`APP_WIFI_SSID` / `APP_WIFI_PASS`）与 `APP_SERVER_HOST`，
> 且服务器电脑放行 8080 入站。**命令入队 ≠ 已送达**：只有串口写出成功或板端确实在轮询才算可送达，
> 否则界面如实提示"尚未送达"，绝不声称对方已收到。

---

## 6. 运行与演示步骤（一人一设备验证）

1. **准备**：安装驱动（本板为原生 USB，VID 303A，无需 CH340/CP210x 驱动）；装好 `serialport`、`ws`（`npm install`）。
2. **烧录**：按第 4 节流程，先在网页点「释放串口」释放 COM4，再用 ESP-IDF 烧录（环境在 `C:\Espressif`）：
   ```bash
   npm run firmware:flash      # = idf.py build + flash -p COM4
   # 或分步：npm run firmware:build  然后  npm run firmware:flash
   ```
   烧录前在 `firmware/s3eye_imu_idf/main/app_config.h` 填好 WiFi、`APP_SERVER_HOST`（服务端局域网 IP）与 `APP_DEVICE_ID`。
3. **启动服务**：`npm start`，确认控制台无 `EADDRINUSE`。
4. **当堂验证一个传感源（IMU）**：
   - 板子上电 → 网页状态变绿，三轴面板出现 g / m/s² 数值；
   - 平放板子，验证 Z≈1g、X/Y≈0（单位核对）；
   - 打开"VPS 原始记录 → 查询本组"，确认**记录数与上报帧数一致**（一人一记录）；
   - 停止采集（断电或暂停程序），页面出现「未更新」徽章并**保留旧时间与末值**；重新采集后恢复实时。
   - 物理拔掉 USB → 页面**立即清空**，无任何模拟数据。
5. **导出留痕**：记录面板「导出 CSV」可下载 `data/records.csv` 作为提交佐证。

---

## 6.1 嵌入式调试过程说明（教师要求）

当"板子插着却看不到数据"时，按以下顺序定位，平台已内置对应工具（网页「诊断」「波特率探测」按钮）：

| 步骤 | 观察点 | 结论 |
|---|---|---|
| 1 | 网页「诊断」→ `bytesReceived` | 0 = 固件没往该口输出；>0 但 0 行有效 = 格式/换行问题 |
| 2 | 串口 VID | `303A` = S3 原生 USB（波特率无效）；`1a86/10c4` = 外挂芯片（波特率必须匹配） |
| 3 | 「波特率探测」逐个波特率监听 | 全部 0 字节 → 固件未输出到该口（S3 需 `USB CDC On Boot=Enabled`） |
| 4 | 任意串口监视器（如 `npm run firmware:monitor` / 串口调试助手） | 有输出而平台没有 → 监视器独占了串口，先关闭再连网页 |
| 5 | 板子 RST 键 | 看是否打印启动日志，判断 console 是否在 USB 口 |

**本板（ESP32-S3-EYE）的实测结论**：无 USB-UART 桥接芯片，出厂 ESP-IDF 固件的 console 默认在 UART0，因此**从 USB 口读不到它的输出**。这正是采用 **WiFi 独立网络上传**（而非依赖 USB 串口）的原因——既绕开该限制，又满足"独立网络上传"的作业要求。

**无线侧调试**：板端串口日志会打印 `[wifi] IP=… RSSI=…`、`[http] 200 成功=N 失败=M`；服务端 `/api/diag` 与网页「VPS 原始记录」可确认数据是否落盘；两端时间用 `skew_ms` 对照。

### 6.2 WiFi 独立网络连通性排查（2026-09-23 实测记录）

要让板子**脱离 USB**、走 WiFi 独立网络上报，本组遇到的障碍与逐项排查：

| # | 排查项 | 方法 | 结果 |
|---|--------|------|------|
| 1 | 服务器电脑有无线网卡吗 | `netsh wlan show drivers`、`netsh interface show interface` | **没有**，只有一块有线网卡（`10.1.41.112/24`，网关 `10.1.41.254`） |
| 2 | 学校 WiFi 与有线网互通吗 | 手机连 `SZIT-WLAN` 后浏览器打开 `http://10.1.41.112:8080` | **能打开** → 两网之间有路由、**没有客户端隔离** |
| 3 | 防火墙放行了吗 | `netsh advfirewall firewall show rule name=all dir=in` | ❌ `node.exe` 规则**只覆盖「公用」**，而以太网是**「专用」** → 入站 8080 会被丢包。已补规则 `IMU Monitor 8080 LocalSubnet`（域/专用/公用，`remoteip=localsubnet`） |
| 4 | 板子能看到这个 SSID 吗 | 固件内置 2.4GHz 扫描（`WIFI_SCAN_ON_BOOT`） | ❌ **扫到 14 个 2.4GHz 网络，`SZIT-WLAN` 不在其中** |

**根因**：`SZIT-WLAN` **只广播 5GHz**（手机 WiFi 详情里「频率」显示 `5 GHz`），
而 **ESP32-S3 只支持 2.4GHz** —— 芯片硬件限制，无法通过配置解决。

**排查中踩到的两个固件陷阱**（已修复，提交 `aa9b6ea`）：

1. `esp_wifi_start()` 会触发 `STA_START` 事件并**立即发起连接**。此时
   `esp_wifi_scan_start()` 拿不到结果，`esp_wifi_set_config()` 返回
   `ESP_ERR_WIFI_STATE`；若外面套了 `ESP_ERROR_CHECK` 会直接 `abort()`，
   表现为**开机循环崩溃**。
2. `esp_wifi_set_config()` 会把配置**写入 NVS**，因此从第二次开机起，
   `esp_wifi_start()` 就用 NVS 里的旧配置自动连接，STA 长期停在 connecting。

**解法**：新增 `s_wifi_paused` 标志，在 `STA_START` / `STA_DISCONNECTED`
事件处理里抑制自动重连，让 STA 停在空闲态再扫描；扫完清标志再连。
同时把 `set_config` 的 `ESP_ERROR_CHECK` 降级为告警，避免配置失败拖垮整机。

**当时的结论**：本组学校 WiFi 无法用于板端独立联网。

---

#### ✅ 后续进展：已跑通（2026-09-28 实测）

上述阻塞**已经解决**，板子现在**确实在走 WiFi 独立网络上报**：

| 检查项 | 实测值 |
|--------|--------|
| 板端 IP | `10.1.41.123`（与服务器 `10.1.41.112` 同网段） |
| 上行 | `transport: wifi`（`/api/state`） |
| 下行 | `wifiPolling: true`，`pollCount` 持续增长 |
| 板端日志 | `上传成功 成功=1771 失败=248` |

**证明"确实是独立网络、不是 USB 冒充"的方法**（可当堂复现）：

```bash
# 1) 记录当前帧号
curl -s http://127.0.0.1:8080/api/state        # 看 seq

# 2) 释放串口 —— 等价于"拔掉 USB"
curl -s -X POST http://127.0.0.1:8080/api/disconnect

# 3) 等十几秒再看：seq 仍在增长，说明数据来自 WiFi
curl -s http://127.0.0.1:8080/api/state        # transport 仍为 wifi，seq 继续增大
```

实测：释放串口后 12 秒，`seq` 从 2487 增至 2570（+83 帧），`transport` 保持 `wifi`。
**串口断开而数据不断 —— 这是"独立网络上传"最直接的证据。**

> 顺带修掉一个会破坏「一帧观测 = 一条记录」的真 bug：串口读取处调用
> `handleLine()` 时漏传来源标记，导致串口数据被标成 `wifi`，且「串口优先」
> 规则的判断条件永远不成立 —— 双通道同时在线时同一帧被记录两次
> （实测 228 行里 107 行重复）。详见提交 `911d786`。

**已知交互**：摄像头推流与 IMU 上报共用同一条 WiFi 链路，推流会分走一部分
上行带宽。对照实验（每档 18 秒）显示摄像头关闭时 IMU 约 7.1~8.0 条/秒，
推流时 4.5~7.6 条/秒，**波动较大**，主因是校园 WiFi 链路质量本身。
需要完整采样率时可先停推流。详见 §11.7。

---

## 7. 自检脚本（64 个测试文件、1760 项断言，全部通过）

> **跑自检前不必拔开发板**：测试实例统一使用 `test/.test-config.json` 隔离配置
> （`autoDetect:false`）。若让测试实例连上真实板子，板子持续上报会使
> "停采保留"类断言失效 —— 那是**假失败**，不是代码问题（2026-09-28 已定位并修复）。
> 同理，测试实例统一注入 `NL_CONFIG_PATH=<test>/.test-nl-local-absent.json`，
> 避免读到本机 `config.local.json` 里的真实 LLM 密钥而使断言受本机环境影响。

一条命令跑全量（推荐）：

```bash
npm test                      # 编排器自动分配隔离端口，板子插着、服务没起都能跑
npm run test:unit             # 纯解析/格式化，无需硬件，快
npm run test:integration      # 服务端链路
npm run test:nl               # 第 4 周自然语言模块
```

也可逐个跑：

```bash
node test/parse-test.js       # 10 项  通用解析：JSON/键值/中文键/误解析防护
node test/e2e-test.js         # 14 项  空状态 / 上报 / 停采保留 / 断开清空
                              #        （E2E_PORT=8099 自起隔离服务，不占用 8080）
node test/feature-test.js     # 14 项  诊断接口 / 录制导出 / CSV

# 自带服务，无需先启动（各自用独立端口）
node test/storage-test.js     # 19 项  落盘 + 查询 + 停采保留
node test/ws-test.js          #  9 项  WebSocket sample/stale/cleared 推送结构
node test/acceptance-test.js  # 12 项  全链路验收：固件形状数据→落盘→页面→停采
node test/verify-test.js      #  6 项  本组设备身份校验（本组/非本组/关闭校验）
node test/help-test.js        # 26 项  第 3 周教学求助闭环（状态不前进 / 回执确认 / 不污染数据链路）
node test/nl-test.js          # 37 项  第 4 周意图解析与诚实性回复
node test/nl-config-test.js   # 44 项  第 4 周 LLM 配置增删改查与降级
node test/handleline-guard-test.js  # 23 项  空帧守卫：只含元数据的帧不落盘（8091）
node test/voice-test.js       # 112 项 第 5 周语音链路接口契约（8090）
node test/voice-layout-contract-test.js  # 25 项  第 5 周 WAV 数据布局静态契约
node test/voice-longpress-test.js  # 26 项  第 5 周长按 2 秒录音：按下不录、放宽松开不录、录音中按键即停
node test/voice-mic-preflight-test.js    # 24 项  第 5 周识别前麦克风自检（零设备不得说成"权限被拒"）
node test/voice-asr-test.js   # 50 项  第 5 周转写接口：URL 归一化/失败分类/隐私默认关闭
node test/command-ack-test.js # 95 项  命令 ack 通道：accepted/busy/timeout/error/channel_unavailable/mock
node test/cam-ack-contract-test.js  # 36 项  摄像头回执契约：等板端 ack、no_camera 如实上报、前端 errno 翻译与重试
node test/voice-link-contract-test.js  # 22 项  链路自检面板静态契约（板端在线/上传通道/板端 WiFi/最近一次录音）
node test/voice-stale-test.js  #  9 项  旧语音快照超过 10 分钟按历史渲染，不再冒充当前状态
node test/firmware-wifi-skip-test.js  # 16 项  固件静态契约：WiFi 未连不刷屏、upload_skip 上报、断线指数退避
node test/firmware-keepalive-test.js # 20 项  固件静态契约：帧上传复用长连接（热路径不建连、失败即销毁重试、复用上限）
node test/firmware-ntp-resync-test.js # 14 项  固件静态契约：开机没对成时，拿到 IP 后补做一次 NTP（不阻塞事件循环、只补一次、任务函数用 vTaskDelete 而非 return）
node test/board-time-test.js # 12 项  板端时间三列落盘：board_ts / board_iso / skew_ms 都要有值，且 iso 不许混进 fields
node test/firmware-upload-queue-test.js # 24 项  固件静态契约：上传移出采样循环（队列非阻塞、退避随任务搬迁、upload_drop 如实上报）
node test/voice-serial-upload-test.js # 23 项  录音 WAV 走 USB 串口回传：组装器二进制往返 + 服务端/固件契约
node test/voice-local-asr-test.js # 23 项  本机离线识别（Windows System.Speech）：真识别合成语音、静音不瞎猜、接线契约
node test/voice-vosk-asr-test.js # 30 项  本机离线识别（Vosk 中文模型）：真识别合成语音、静音不瞎猜、引擎优先序契约
node test/voice-asr-fallback-test.js # 47 项  云端转写失败自动回退本机（429 实测：回退出文字、两边都没文字时如实报错、开关可关闭）
node test/voice-cancel-test.js       # 63 项  第 6 周：取消（迟到结果丢弃、新任务不被旧结果覆盖）、澄清上下文、时序采集
node test/snapshot-store-test.js     # 81 项  第 7 周：采集记录仓库（四态机、单飞、旧帧拒绝、保留最近 5 张、回读）
node test/snapshot-test.js           # 74 项  第 7 周：按需采集接口与页面契约（本次成功/失败/遮挡、必须带 shot_id 取图）
node test/vision-infer-test.js       # 50 项  第 8 周：视觉推理核心（本地可用性四态、场景收敛、越界裁剪、outcome 分支、纠正、三对应）
node test/vision-api-test.js         # 30 项  第 8 周：视觉接口（隔离实例、cloud_disabled 隐私闸门、缺 id/404/409、纠正、落盘）
node test/vision-ui-contract-test.js # 33 项  第 8 周：前端契约（未校准声明、禁「准确率」、无坐标字段、接口接线、记录两行布局防重叠）
node test/vision-ask-test.js         # 31 项  第 9 周：主动询问状态机（触发/去重/冷却/超时/确认/忽略/纠正解除）
node test/vision-ask-api-test.js     # 21 项  第 9 周：询问接口（隔离实例、冷却不打扰、语音口令、纠正解除）
node test/vision-ask-ui-test.js      # 19 项  第 9 周：前端契约（横幅最高优先级、两按钮、语音接线）
node test/source-status-test.js      # 18 项  第 10 周：多源状态机（五态/双时间/陈旧/no_fix/last_fix）
node test/sources-api-test.js        # 20 项  第 10 周：多源接口（隔离实例、补传按观测时间、no_fix、注入限制）
node test/sources-ui-test.js         # 21 项  第 10 周：前端契约（多源页、年龄、对比提示、不造坐标）
node test/context-engine-test.js     # 27 项  第 11 周：交互上下文引擎（三层/规则/冲突/无危险）
node test/context-api-test.js        # 16 项  第 11 周：/api/context（隔离实例、陈旧非当前、冲突）
node test/context-ui-test.js         # 19 项  第 11 周：前端契约（三层、观测/推断、规则版本）
node test/preferences-test.js        # 20 项  第 12 周：偏好引擎（五类反馈/静默/版本回退/重置）
node test/preferences-api-test.js    # 19 项  第 12 周：/api/preferences*（隔离实例、回退、恢复默认）
node test/preferences-ui-test.js     # 23 项  第 12 周：前端契约（偏好页、版本、统计、非自动学习）
node test/capabilities-test.js       # 11 项  第 13 周：能力目录（device/edge/cloud、离线降级）
node test/target-infer-test.js       # 7 项   第 13 周：目标端推理适配器（target_device/edge_host、待补）
node test/capabilities-api-test.js   # 16 项  第 13 周：/api/capabilities* + 离线 NL 降级 + target-infer
node test/capabilities-ui-test.js    # 19 项  第 13 周：前端契约（能力页、断网开关、待补提示）
node test/outbox-test.js             # 17 项  第 14 周：离线待同步队列（五态/容量/丢弃/命令TTL/backfill）
node test/sync-api-test.js           # 12 项  第 14 周：/api/sync* + 回环模拟远端 + 断网注入
node test/sync-ui-test.js            # 18 项  第 14 周：前端契约（同步页、双状态、补传、丢弃告警）
node test/week15-integration-test.js # 8 例  第 15 周：系统联调异常序列（重复/取消/过期/服务不可用/乱序）
node test/week16-metrics-test.js     # 10 项  第 16 周：体验指标计算器（仅公式；synthetic 夹具）
node test/voice-hero-contract-test.js # 68 项  语音页「现在在做什么」决策卡与大字文字卡契约 + 指示灯心跳/四档状态契约
node test/diag-hygiene-test.js # 13 项  /api/diag 口径：设备日志行单独计数、不再算「无效行」；设备路径不被 WiFi 标签冒充
```

以下需真实开发板在线，**不在**编排器内，手动跑：

```bash
node test/manual/voice-hil.js            # 真机端到端：录音 → 上传 → 独立复核 WAV 电平
node test/manual/voice-hil.js --speak    # 同上，并提示你对着板子说话
node test/manual/probe-voice-stop.js 5 2 # 真机探针：5 轮 start → 2s → stop 的时长稳定性
node test/manual/fps-baseline-test.js    # 帧率基线回归：中位帧间隔 > 250ms 即失败（只读 GET /api/state）
node test/manual/records-pollution-check.js before|after   # 真实 data/records.ndjson 污染取证
```

`fps-baseline-test.js` 判据是**相邻帧间隔的中位数**（不用「快慢帧次数比」—— 2026-10-15 那次用次数比在未修复固件上误报过全绿）。
它把采集窗口切成 4 段各算中位数，超标窗占比 ≥ 2/3 才判失败，避免恰好挑到链路好的几十秒。
**采集窗口跑满却凑不满 60 帧不是 skip 而是 fail**：0.33 fps 时该来的帧没来，本身就是退化。
没有设备在线（`connected=false` / 服务端不可达）时明确打印「跳过 ≠ 通过」并以退出码 0 结束。

改完代码后可再跑只读审计（不改任何文件）：

```bash
npm run audit                 # 未使用函数 / 接口交叉核对 / 重复函数体
```

---

## 8. 提交清单（作业要求）

- [x] **板端代码**：`firmware/s3eye_imu_idf/`（ESP-IDF 工程，`main/main.c` + `main/app_config.h`：`APP_DEVICE_ID`、QMA7981 IMU 读取、NTP 对时、WiFi 上传 + USB 串口兜底）
- [x] **服务端代码**：`server.js`（接收 / NDJSON 落盘 / 查询接口 / WebSocket 推送 / 三态策略 / 身份校验）
- [x] **网页代码**：`public/index.html` `app.js` `style.css`（三轴展示、未更新提示、VPS 查询、本组校验；**未写死任何数值**）
- [x] **部署入口**：§5（`HOST`/`PORT` 环境变量、`config.json`、板端 `SERVER_HOST` 对照）
- [x] **一帧真实观测 ↔ 一条对应记录**：§3.3 + 「VPS 原始记录」面板 + `/api/records`
- [x] **个人修改与运行说明**：§0.1 个人必改项 + §6 运行步骤
- [x] **嵌入式调试过程说明**：§6.1
- [x] **备用路径（无 VPS）**：§5（本机 `0.0.0.0` 当服务器）
- [x] **（第 2 周）远程采集功能**：`#collect` 页 + `POST /api/collect` + 板端 `collect_once`（§9）
- [x] **（第 2 周）请求—设备回执—新观测记录**：`/api/collect` 状态机 + 带 `request_id` 的落盘观测
- [x] **（第 2 周）首版状态图**：[`docs/week2-remote-collect.md`](docs/week2-remote-collect.md)
- [x] **（第 2 周）向个人项目迁移（为某个动作加执行结果追踪）**：[`docs/week2-remote-collect.md`](docs/week2-remote-collect.md) §八（唯一 id + 执行者回执 + 带同一 id 的新证据，三件套）
- [x] **（第 3 周）实体按键与反馈**：板端 `btn_task`（ADC 自适应校准）+ `ui_task`（LED 快闪/慢闪 + ST7789 中文状态）+ `lcd_font.h`（自动生成字模）
- [x] **（第 3 周）双向交互与取消**：`#help` 页 + `GET/POST /api/help` + 板端 `viewer_ack` / `help_cancel`
- [x] **（第 3 周）任务说明、走查与改进记录**：§10 + [`docs/week3-button-feedback.md`](docs/week3-button-feedback.md)（状态图/时序图/实测/迁移）
- [x] **（第 5 周）按键录音与语音链路**：板端 `voice_record.c`（I2S 去交错 + WAV）+ `#voice` 页 + `/api/voice*`（§13）
- [x] **（第 5 周）运行位置与失败反馈说明**：§13.2（分工硬约束）+ §13.4（无声/识别失败/超时均有中文原因）

> 提交前只需完成 **§0.1 的三处个人必改项**（WiFi、`SERVER_HOST`、`DEVICE_ID` ↔ `expectedDeviceId`），其余代码开箱即用。

---

## 9. 第 2 周：Web 远程采集指令与执行结果反馈

### 9.1 本周问题的答案

> 点击「采集一次最新数据」，怎样证明开发板进行了**新采集**，而非页面重新显示了数据库中的**旧值**？

**页面不读数据库最后一条当结果，只认带本次 `request_id` 的观测。**
数据库里的旧记录**根本不含这个 id**，物理上无法冒充。四条证据：

| # | 证据 | 实测 |
|---|------|------|
| ① | `request_id` 回环（服务端生成 → 下发 → 板端原样回传） | `req-20260918-102921-0001` |
| ② | 板端 `seq` 严格递增（证明是新采样，不是重发旧帧） | 926 → 927 |
| ③ | 观测到达时刻晚于命令下发时刻 | ✅ |
| ④ | 页面只渲染带该 id 的观测；超时明确显示「没有新观测」 | ✅ 不回退显示旧值 |

界面上 ①②③ **逐条打勾展示**。

### 9.2 关键设计

- **命令通道独立于数据通道**：暂停周期上报后，命令通道仍然有效 —— 这正是当堂验证要考察的点
- **观测 = 普通数据帧 + `request_id`**：落盘 / 展示 / 历史查询全部复用，无需新增解析分支
- **未改动底层通信协议**：只在现有串口之上叠加一层命令语义
- **本机即服务器**：浏览器可在局域网任意设备打开页面点按钮，命令照样下发到开发板

### 9.3 当堂验证步骤与实测

| 步骤 | 操作 | 预期 | 实测 |
|------|------|------|------|
| 1 | 点「暂停周期上报」 | 曲线停止刷新，命令通道保持 | ✅ 数据停止，`reportPaused=true` |
| 2 | 保持暂停，点「采集一次最新数据」 | 收到**新观测**，带 `request_id` | ✅ `completed`，seq **1043→1044** |
| 3 | 改变开发板姿态后采集 | 新观测反映当前姿态 | ✅ 数值随姿态变化 |
| 4 | 关闭/断开设备后采集 | 等待后**超时**，旧值**不能**被标成本次完成 | ✅ `timeout`，观测区为空 |
| 5 | 连续点击多次 | 每次独立 `request_id`，各自采样 | ✅ 3 次独立 id，seq 1793→94 / 1795→96 / 1797→98 |

> **超时 ≠ 硬件故障** —— 界面明确提示，只报告「本次未收到新观测」。

### 9.4 模拟模式（备用路径）

`config.json` 的 `mockDevice: true` 让服务端自答回执与观测，用于无板联调。
**所有模拟结果都带 `simulated` 标记**，界面显示红色「模拟」徽章，**绝不冒充实物命令**。

### 9.5 交付物

- **远程采集功能**：`#collect` 页 + `POST /api/collect` + 板端 `collect_once`
- **请求—设备回执—新观测记录**：`/api/collect` 列表 + 落盘的观测记录（带 `request_id`）
- **首版状态图**：[`docs/week2-remote-collect.md`](docs/week2-remote-collect.md)（mermaid 状态机 + 时序图）

---

## 10. 第 3 周：按键触发与物理反馈闭环

### 10.1 本周问题的答案：三种反馈，三层含义

> 佩戴者按下按键，**自己**和**查看信息的人**分别应获得什么反馈？

| 阶段 | 谁看到 | 形式 | 依赖网络？ |
|------|--------|------|-----------|
| ① **本地确认** | 佩戴者 | 板端 **LED 快闪** + 屏幕「求助已发送」 | ❌ **完全不依赖** |
| ② **远端接收** | 查看者 | 网页出现求助 + 导航红点 | ✅ |
| ③ **查看者回应** | 双方 | 网页点「我已收到」→ 板端 **LED 慢闪** + 屏幕「对方已收到」 | ✅ |

**三者不可颠倒、不可伪造**：① 在按下瞬间完成；② 只有服务端真收到才出现；③ 只有板端真收到 `viewer_ack` 才显示。

### 10.2 硬件依据（官方 ESP32-S3-EYE v2.2 用户指南 + esp-bsp）

| 用途 | 引脚 | 关键约束 |
|------|------|----------|
| 功能按键（ADC 电阻分压，6 个键共用一个通道） | **GPIO1** (ADC1_CH0) | 无键时接近满量程；固件上电自适应校准阈值 |
| Module Power LED（仅 1 颗） | **GPIO3** | ★ **必须开漏输出**，拉高会烧 LED |
| LCD 1.3" 240×240 ST7789 | PCLK=21 / MOSI=47 / DC=43 / CS=44 / 背光=48 | SPI3 |
| 蜂鸣器 | **板载没有** | 实体反馈用 LED + 屏幕实现 |

> **与老师开发板的差异**：本板按键是 **ADC 电阻分压式**（非独立 GPIO），且**没有蜂鸣器**。
> 因此用 **LED + LCD** 完成"实体反馈输出"，功能等价。

### 10.3 协议（叠加在既有链路上，未改传输层）

```jsonc
// 上行：板端 → 服务端（复用数据帧同一条 USB/WiFi 链路）
{"type":"help","event":"request","help_id":"help-20260921-101000-0001","device":"...","seq":130,...}
{"type":"help","event":"cancel","help_id":"help-...",...}
// 下行：服务端 → 板端
{"cmd":"viewer_ack","request_id":"help-..."}   // 查看者已回应
{"cmd":"help_cancel","request_id":"help-..."}  // 查看者取消
// 板端回执（复用既有 ack 通道）
{"type":"ack","request_id":"help-...","status":"ack_shown"}
```

> `request_id` 以 `help-` 开头，服务端据此把回执路由到**求助模块**，形成"板端已确认显示"的最终证据。

### 10.4 状态图

- **板端**：`空闲 → 求助已发送 →（收到 viewer_ack）对方已收到 /（再次按键）已取消`
- **服务端**：`idle → received → acknowledged`，异常分支 `cancelled`；命令通道不可用时**状态不前进**

完整 mermaid 状态图与时序图见 [`docs/week3-button-feedback.md`](docs/week3-button-feedback.md)。

### 10.5 实体反馈对照表

| 板端状态 | LED（GPIO3） | 屏幕（240×240） |
|----------|--------------|------------------|
| 空闲 | 灭 | 黑底「空闲」 |
| 求助已发送 | **快闪**（200ms 周期） | 红底「求助已发送 / 等待回应」 |
| 对方已收到 | **慢闪**（900ms 周期） | 绿底「对方已收到」 |
| 已取消 | 灭 | 灰底「已取消」 |

### 10.6 当堂验证（两条硬指标）

| # | 指标 | 实现保证 |
|---|------|----------|
| ① | **断开外网后，本地仍能确认按键已触发** | `on_button_press()` 先改屏幕/LED，**之后**才尝试上报；`led_init/lcd_init/btn_task` 都在 `wifi_init()` **之前**启动 |
| ② | **无远端接收证据时不得显示「对方已收到」** | 服务端 `createHelpAck()` 在无进行中求助时直接拒绝；串口未打开时**状态不前进**并明确提示"未送达"；板端只在 `cmd=="viewer_ack"` 分支改屏幕 |

**服务端实测（curl 模拟板端上报）**：

```
1) 初始            status=idle
2) 板端上报求助     status=received  help_id=help-...-0001  seq=123
3) 点「已收到」(无串口)  ok=False  status=received（不前进）  ack_channel_ok=False
                     note=⚠ 回应未送达设备：命令通道不可用（串口未打开）。板端不会显示「对方已收到」。
4) 板端取消        status=cancelled
5) 模拟模式回应     status=acknowledged  mockDevice=True
6) 板端回执 ack_shown  ack_delivered=True
事件历史：received → ack_failed → cancelled → received → ack_mock → reset → received → ack_delivered
```

**实物按键验证进展**：

- ✅ **已确认（2026-09-28 佩戴者实测）**：按下板上功能键 → **Web 端出现响应**（求助被服务端接收并显示在页面上）。
- ⏳ **仍需补验**：① 板端 LED 快闪 + 屏幕「求助已发送」的目视确认；② 网页点「我已收到」→ 板端显示「对方已收到」；
  ③ 求助中再按键 → 板端「已取消」；④ **拔掉网线后按键，本地反馈照常**（当堂硬指标① 的最终证据）。

> 服务端求助事件仅存内存、不落盘，服务重启即清零；上述"已确认"项为佩戴者口述，未留存日志。
> 需要可提交的日志证据时，请在服务运行中重按一次并同时抓板端串口日志。

### 10.7 走查与改进记录

| 发现 | 原因 | 改进 |
|------|------|------|
| 加了 `REQUIRES esp_adc esp_lcd ...` 后 `esp_timer.h` 找不到 | main 组件的默认依赖被显式 `REQUIRES` 覆盖 | 撤销 `REQUIRES`，main 自动获得全部组件 |
| 编译期 `CreateProcess failed`（ccache 无法被 ninja 拉起） | 手工经 PowerShell `export.ps1` 准备环境时，ninja 拉不起 ccache | 改用项目自带的 `npm run firmware:build`（`scripts/idfwrap.py`）即正常。该问题只出现在手工 export 的路径上；实测编译产物 0xec050 字节 |
| 网页可能"谎报"对方已收到 | 原设计只看点击动作 | 增加**板端回执** `ack_shown` → `ack_delivered` 三态（等待/是/否），界面明确区分 |

### 10.8 向个人项目迁移（确认/取消机制）

确认/取消已抽象为「**`help_id` + 状态机 + 回执**」三段式，迁移时只需替换三个部件，协议字段与状态语义可原样复用：

| 部件 | 本周实现 | 可替换为 |
|------|----------|----------|
| 触发源 | 板载功能按键（ADC） | 触摸 / 语音唤醒 / 传感器阈值 |
| 反馈执行器 | GPIO3 LED + ST7789 屏幕 | 马达 / 蜂鸣器 / 更大屏幕 |
| 传输通道 | USB 串口 + WiFi HTTP | MQTT / WebSocket / 4G 模组 |

> 关键约束不变：**本地确认必须先于且独立于网络**；**没有回执就不宣称对方已收到**。

---

## 11. 扩展功能：板载摄像头实时画面（超出作业要求）

### 11.1 做了什么

新增「摄像头」页：点「开启实时画面」即可看到开发板 **OV2640** 的实时画面；
可调**分辨率 / 画质 / 帧率**；另有**高清单张抓拍**（拍完可下载），
抓拍时临时切到高分辨率、**拍完自动切回直播分辨率，不打断直播**。

### 11.2 架构：不给板子写 HTTP 服务

板子始终是 **HTTP 客户端**（服务端连不上它），所以没有走"板子自己开视频流服务器"
的常规路线，而是：

```
板端抓帧 → JPEG → base64 内联 JSON → 复用既有上行链路（USB 串口 / WiFi）
   → 服务端保留最近一帧 + MJPEG 转发
   → 浏览器 <img src="/api/cam.mjpg">（原生支持 multipart/x-mixed-replace）
```

**好处**：不新增传输层；**串口与 WiFi 两种传输下同一套逻辑都成立**
（实测纯 WiFi 下可正常推流，速率约 2.8 fps）。

### 11.3 硬件依据（均来自官方，非猜测）

| 项 | 值 | 来源 |
|----|----|------|
| 摄像头 | OV2640，200 万像素，DVP 并口 | ESP32-S3-EYE 官方用户指南 |
| XCLK / PCLK / VSYNC / HREF | 15 / 13 / 6 / 7 | esp-bsp `bsp/esp32_s3_eye/include/bsp/esp32_s3_eye.h` |
| D0–D7 | 11, 9, 8, 10, 12, 18, 17, 16 | 同上 |
| **PWDN / RESET** | **未连接（填 -1）** | 同上 |
| PSRAM | 8MB **Octal**（ESP32-S3R8） | 官方指南规格表 |

> ⚠️ **易错点**：`esp32-camera` 自带测试文件里写的是 `PWDN=43 / RESET=44`，
> 那是**别的板子**。S3-EYE 上 **GPIO43/44 是 LCD 的 DC/CS**，照抄会把屏幕搞坏。

### 11.4 实现中真正卡住的三处（均已解决）

1. **I2C 驱动冲突** —— IMU 用新版 `i2c_master` 驱动，而组件的 `sccb.c` 用旧版
   `driver/i2c.h`，两套驱动不能同装一个端口；偏偏摄像头 SCCB（GPIO4/5）与 IMU
   **共用同一条总线**。解法：组件在 IDF≥5.4 下会编译 `sccb-ng.c`（走新版驱动），
   并支持 `pin_sccb_sda=-1 + sccb_i2c_port=N` **复用已有总线**，无需改 IMU 代码。
2. **符号冲突** —— 本模块原函数名 `cam_init` 与组件导出的同名公开符号撞车，
   导致组件内部调用被链接到本模块，报 `cam_hal: cam_init(538): config pointer
   is invalid`（指针明明非空却报 NULL）。解法：全部加 `cam_stream_` 前缀。
3. **分区放不下** —— 加入组件后固件 1.04MB，默认 1MB app 分区装不下。
   解法：`sdkconfig.defaults` 改用 large 分区（1.5MB）。

### 11.5 如实性：分辨率以实际字节为准

`framesize_t` 枚举与网上流传的旧资料**不同**（多了 `QCIF(176x144)`、`320X320`，
导致 QVGA/CIF/VGA 索引整体后移）：

| 索引 | 旧资料 | **实际** |
|------|--------|---------|
| 5 | 320x240 | 240x240 |
| 6 | 400x296 | **320x240（QVGA）** |
| 10 | 1024x768 | **640x480（VGA）** |

因此**不信上报值**：服务端直接解析 JPEG 头（SOF0）取真实宽高，
页面上显示的分辨率**不可能与实际画面不符**。

### 11.6 接口

| 接口 | 说明 |
|------|------|
| `GET /api/cam` | 状态（帧数 / 帧号 / 分辨率 / 单帧大小 / 观看者 / 快照信息） |
| `POST /api/cam` | `{"action":"start"｜"stop"｜"set"｜"shot", ...}` |
| `GET /api/cam.jpg` | 最近一帧 JPEG |
| `GET /api/cam.mjpg` | MJPEG 实时流 |
| `GET /api/cam/snapshot.jpg` | 手动抓拍的那一张（可下载） |

板端命令：`cam_on` / `cam_off` / `cam_shot` / `cam_set` / `cam_status`

### 11.7 与 IMU 上报的相互影响（实测）

两者共用同一条上行链路，推流会占用带宽。2026-09-28 做了对照实验
（每档 18 秒，看落盘记录数）：

| 场景 | IMU 记录速率 |
|------|-------------|
| 摄像头关闭 | **7.1 ~ 8.0 条/秒**（复测两次） |
| 推流中 QVGA@5fps | 7.6 条/秒 |
| 推流中 QVGA@2fps | 6.5 条/秒 |
| 推流中 240x240@2fps | 4.5 条/秒 |

> **数据波动较大**（同一条件下复测相差约 15%），且更省的分辨率反而更低 ——
> 说明主要影响因素是校园 WiFi 链路本身的质量，而不只是推流开销。
> 结论只能定性：**推流会分走一部分上行带宽，建议需要完整采样率时先停推流。**

**关于上报速率本身**：板端目标周期 100ms（10Hz），实测帧间隔中位数约 108ms
—— 即**单帧的上报开销（printf + HTTP POST）不到 100ms**，不是瓶颈。
未达 10Hz 的差额主要来自链路抖动与任务调度，属于正常范围。

> 曾一度认为"板端每帧新建 HTTP 连接"是主要瓶颈，**该判断有误**：
> 帧间隔中位数 108ms 已接近 100ms 目标周期，说明每帧开销很小。
> 开 keep-alive 或批量上报的收益因此十分有限（估计 +10% 量级），
> 不值得为此改动固件，故未实施。

---

### 11.8 抓拍失败的真实原因：base64 缓冲内存分配不足（2026-09-28 修复）

**现象**：高分辨率抓拍大概率失败，且**完全静默** —— 前端一直显示
"已下发抓拍命令，等板端回传…"，直到 15 秒后才报超时。

**现场证据**（板端串口日志）：
```
摄像头参数已更新：640x480 / 质量8     ← 命令收到了，分辨率也切了
摄像头参数已更新：320x240 / 质量8     ← 又切回来了
（中间没有任何"抓拍一帧"，也没有"抓帧失败"）
```

**定位方法**：分辨率梯度对照实验（每个分辨率连抓 3 次）

| framesize | 分辨率 | 修复前 | 修复后 | 帧大小 | base64 缓冲需求 |
|-----------|--------|--------|--------|--------|----------------|
| 6 | 320x240 QVGA | 3/3 | 3/3 | ~7.5 KB | ~10 KB |
| 8 | 400x296 CIF | 3/3 | 3/3 | ~10.6 KB | ~14 KB |
| 10 | 640x480 VGA | **1/3** | **3/3** | 14.9 KB | ~20 KB |
| 11 | 800x600 SVGA | **0/3** | **3/3** | 更大 | 更大 |

失败率随内存需求**单调上升**，分界点约 14KB 帧 / 20KB 缓冲 —— 典型的内存分配失败特征。

**根因**：`cam_send_frame_locked()` 里 base64 转换缓冲用的是普通 `malloc`。
而该函数有 **4 条 `return 0` 路径，只有 1 条带日志**：
`cam_stream_capture()` 失败有日志；`malloc` 失败、JSON 头溢出、base64 编码失败
三条**完全静默** → 失败时板端不留任何痕迹。

**修复**：
1. base64 缓冲改用 `heap_caps_malloc(cap, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT)`，
   失败回退 `malloc`（帧缓冲本来就在 PSRAM：`fb_location=CAMERA_FB_IN_PSRAM`）
2. 三条静默返回路径**全部补上 `ESP_LOGE`**，写清原因与字节数
3. `cam_take_snapshot()` 改为返回耗时，并**最多重试 3 次**（失败先丢弃一帧再试）
4. `cam_shot` 执行完补一条「抓拍命令执行完毕：成功/失败（耗时 N ms）」

**验证**：烧录后梯度回归 **QVGA / CIF / VGA / SVGA 全部 3/3**；
自动化测试 acceptance 12/0、help 26/0、storage 19/0、ws 9/0、verify 6/0，无回归。

**★ 二次回归（2026-09-28，把前端提供的 5 档全部跑完）—— 发现还有第二层限制**：

| framesize | 分辨率 | 实测帧大小 | 结果 |
|-----------|--------|-----------|------|
| 10 | 640x480 VGA | 10.4 KB | **3/3** ✅ |
| 11 | 800x600 SVGA | 15.2 KB | **3/3** ✅（距上限仅 119 字节） |
| 12 | 1024x768 XGA | 超限 | **0/3** ❌ |
| 15 | 1600x1200 UXGA | 超限 | **0/3** ❌ |

失败时板端会明确打印 `抓拍命令执行完毕：失败（耗时 0 ms）` + `抓帧失败（累计 N 次）`
—— 失败可见，这正是上一节修复带来的价值。

**第二层根因：帧缓冲大小在初始化时算死，运行时改分辨率不会重新分配。**

`managed_components/espressif__esp32-camera/driver/cam_hal.c` → `cam_config()`：

```c
cam_obj->width     = resolution[frame_size].width;            // frame_size = init 时传入的
cam_obj->recv_size = cam_obj->width * cam_obj->height / 5;    // JPEG_MODE_FRAME_SIZE_AUTO=y
cam_obj->fb_size   = cam_obj->recv_size;
```

- `sdkconfig` 中 `CONFIG_CAMERA_JPEG_MODE_FRAME_SIZE_AUTO=y`
- 初始化时 frame_size = QVGA(320x240) → **`fb_size` = 320×240/5 = 15360 字节**，写死
- `cam_config()` **只在 `esp_camera_init()` 时调用一次**；运行时 `set_framesize()`
  只写传感器寄存器，**不重新分配帧缓冲**
- 因此帧超过 15360 字节时 `esp_camera_fb_get()` 直接返回 NULL → 抓帧失败

**★ 800x600 只剩 119 字节余量**（15241 / 15360）—— 画质调好一点就会翻车。
**抓拍推荐用 640x480，800x600 已是极限。**

**处置**：前端抓拍下拉框去掉 1024x768 / UXGA 两档，只留 400x296 / 640x480 / 800x600
（选了必然失败的档位不如不给）。若确要支持更高分辨率，需要二选一：
① 抓拍时 `deinit + init` 到目标分辨率，抓完切回（每次约 2~3 秒，推流会中断）；
② 改 `CONFIG_CAMERA_JPEG_MODE_FRAME_SIZE_AUTO=n` 并手动指定更大的 `fb_size`
（`recv_size` 会一并变大，影响 DMA 与内存占用，必须实测）。

> **教训**：失败路径如果不留日志，排查成本会成倍上升 ——
> 本次真正的问题不是"抓拍失败"，而是**失败不可见**。
> 另外 `cam_stream_set_params()` 忽略了 `set_framesize()` 的返回值，
> 所以日志里"参数已更新：640x480"**不代表切换真的成功**。

---

## 12. 第 4 周：用自然语言查询与请求采集

### 12.1 本周问题的答案

> 用户说「查看上次数据」和「重新采集一次」，系统怎样区分这两件事，并如实告诉用户数据从哪来？

**先分类意图，再按白名单执行，只回复真实结果。** 「查看上次数据」读历史记录并**明确标注不是新采集**；「重新采集一次」才下发采集；含糊的话术返回**候选清单**让用户选，**不擅自执行**；识别不了就如实说「我只能帮你这三件事」。全程用 `engine` 字段标明这句话是 LLM 解析还是规则解析。

### 12.2 意图分类与工具白名单

工具注册表 `NL_TASKS`（`server.js`）把每个能力登记为受限工具，每项含 `promptDesc / apiDesc / short / hint / run` 五个字段，`NL_SYSTEM_PROMPT` 由注册表**自动生成**，不在两处各写一份。

| 意图 | 触发说法 | 行为 |
|------|----------|------|
| `query_last` | 查看上次数据 / 最近一次 | 读历史记录，**标注为历史数据** |
| `collect_once` | 重新采集一次 / 采一次 | 下发一次新采集，等本次结果 |
| `snapshot` | 拍一张看看 / 看一眼 | 触发一次按需图像采集 |
| `location_query` | 我在哪 / 我的位置 | 如实说明**不提供位置**，回复无经纬度 |
| `ambiguous` | 数据（可指三者） | 返回候选，**不执行** |
| `other` | 把温度调高一点 | 列出可用能力，请用户换说法 |

### 12.3 两级解析：LLM 优先、规则兜底

- 已接入授权语言服务：`glm-4.5-flash`（智谱，OpenAI 兼容接口），密钥只放在 `config.local.json`（已 gitignore，**全仓跟踪文件中 0 处出现**）
- `/api/nl/config/test` 实测返回 `{"ok":true,"latencyMs":1326}`
- 解析顺序：**LLM 优先 → 规则兜底**；响应里的 `engine` 字段如实标注是 `llm` 还是 `rule`
- 缺密钥、超时或返回不合法时自动落到规则解析，链路不因外部服务不可用而中断

### 12.4 参数校验与设备范围

- 设备白名单闸门 `nlValidateDevice`：**白名单之外的设备一律拒绝**，不接受任意设备号；只有通过校验的意图才进入 `run`，参数进入执行前核对类型与范围
- 密钥、模型名、端点留在**服务端**，不下发浏览器，也不进模型提示词；**不训练模型**，只把一句话解析成结构化意图
- **位置不生成坐标**：`location_query` 只说明不提供位置，回复里**没有经纬度**，并有测试断言守住

### 12.5 歧义与三类意图实测（2026-11-27 在线取）

| 请求 | 实测结果 |
|------|----------|
| `POST /api/nl {"text":"查看上次数据"}` | `intent=query_last`、`engine=rule`，回复「上次记录（历史数据，不是新采集）：接收于 2026-11-27T01:24:09.260Z，距今约 0 秒。三轴 ac…」 |
| `POST /api/nl {"text":"数据"}` | `intent=ambiguous`，候选 3 个（`query_last` / `collect_once` / `snapshot`），**不执行** |
| `POST /api/nl {"text":"把温度调高一点"}` | `intent=other`，回复「我只能帮你：【查看上次数据】、【重新采集一次】、【拍一张看看】。请换一种说法。」 |

> 回复里的时间与数值都取自**真实记录**；`query_last` 明确写「历史数据，不是新采集」，杜绝把旧值当新采集。

### 12.6 无证据不谎报成功

- **没有设备完成证据时不回复「已采集成功」**；采集复用第 2 周的 `request_id` 回环，只有带本次 id 的观测才算完成
- 超时或失败如实说「本次未收到新观测」，不回退显示旧值；语言服务只是入口，**是否采到仍由设备回执判定**

### 12.7 验证与交付物

```bash
node test/nl-test.js          # 37 项：意图分类、歧义、位置、白名单
node test/nl-config-test.js   # 44 项：语言服务配置与模式切换
```

- **查询 / 采集接口**：`POST /api/nl` + 受限工具白名单
- **说明文档**：[`docs/week4-nl-assistant.md`](docs/week4-nl-assistant.md)（127 行）、[`docs/week4-test-guide.md`](docs/week4-test-guide.md)（146 行）

---

## 13. 第 5 周：按键说话与语音播报

### 13.1 本周问题的答案

> 佩戴者按下按键说一句话，查看者能读到这句说了什么吗？

**能，但链路是分工的**：录音在**板端**，识别与播报在**浏览器**，落盘在**服务端**。

```
BOOT 键 → 板载 MEMS 麦克风 I2S 直采 → WAV(16kHz/16bit/单声道)
   → WiFi 上传 → 服务端落盘 data/voice/ → 浏览器 Web Speech 识别成文字
   → 复用第 4 周 /api/nl 查询 → speechSynthesis 播报
```

### 13.2 分工是硬约束（不是设计选择）

| 环节 | 位置 | 为什么不能换 |
|------|------|-------------|
| 录音 | **板端** | 板子才有麦克风（BCLK=41 / WS=42 / DIN=2） |
| 识别 | **浏览器** | 板端没有算力跑 ASR，也没有联网 ASR 的授权额度 |
| 落盘 | **服务端** | 唯一长期存储 |
| 播报 | **浏览器** | ★ 本板 `BSP_CAPS_AUDIO_SPEAKER = 0`，**物理上没有扬声器** |

★ **任何「板端播报」的实现都是假的**。这一条必须写进验收，否则等于伪造能力。
服务端 `/api/voice/state` 如实返回 `audio_source=board_mic_i2s`、`asr_runs_on=browser_web_speech`，
测试对这两项各有一条断言。

★ 补充（2026-10-30）：Web Speech API **只接受麦克风实时拾音**，没有接口能把 WAV 直接喂给它。
所以它的隐含前提是「这台电脑有麦克风，且能把扬声器播放的录音收进来」。本机实测**零麦克风、零扬声器**
（12 个录音端点全 `NOTPRESENT`/`UNPLUGGED`），因此补了一条**默认关闭**的降级路径：
`POST /api/voice/transcribe` 把已落盘的 WAV 交给服务端识别（智谱 `glm-asr-2512`）。
它不是替换课程要求的 Web Speech，而是「无麦克风时链路还能走完」的备用路；
▲ **默认关闭**，未在 `config.local.json` 里显式写 `"asrEnabled": true` 之前，关闭状态下连一条请求都不外发
（录音不出本机，`test/voice-asr-test.js` 用假 ASR 服务的零命中来证明这一点）。
④ 播报在无扬声器时改为屏幕大字 + 复制，并明确标注「未实际发声」。详见 `docs/week5-voice.md` §五「修复四」。

### 13.3 链路状态机

`idle → recorded → transcribed → task_running → task_done → spoken`，
失败分支 `silent`（没检测到语音）/ `asr_failed`（浏览器没识别出内容）/ `timeout`（链路超时）。

- **没有设备完成证据时绝不显示「已录到」**：`recorded` 之前不许出现采集成功字样
- 三类失败若前端没给 `reason`，服务端补一条中文原因；进入新阶段时清掉上一轮失败原因
- 全链状态可 `GET /api/voice/state` 读到，`stage_text` 是给人看的中文说明

### 13.4 当堂验证

```bash
node test/manual/voice-hil.js --speak            # 真机：录音 → 上传 → 独立复核 WAV 电平
node test/manual/probe-voice-stop.js 5 2         # 真机探针：5 轮 start → 2s → stop 时长稳定性
node test/voice-test.js                   # 112 项接口契约（隔离实例 + 合成 WAV）
node test/voice-layout-contract-test.js   # 25 项数据布局静态契约
node test/voice-asr-test.js               # 50 项服务端转写契约（含「未启用零外发」）
```

`voice-hil.js` **自己重新下载 WAV 并解码算 RMS**，不信服务端自报 —— 服务端说「录到声音」不算证据。
静音时如实报「录到静音」并提示加 `--speak` 复验，不判通过。

### 13.5 ★ 真机暴露的缺陷与修复（2026-10-26）

**现象**：请求录 3 秒，服务端显示 **6144 ms**；请求 6 秒，显示 **10000 ms**（撞上限）。
连续 3 轮结果完全一致 —— 确定性缺陷，不是偶发。

**取证**：

```
3 秒录音 → 196,608 字节 PCM → 98,304 采样
98,304 ÷ 3.072 s = 32,000 采样/秒   ← 但 WAV 头写的是 16,000
前 16 个采样值: -37, 0, -53, 0, -53, 0, -49, 0, ...
奇数下标全部为 0（偶采样 RMS 28.2 / 奇采样 RMS 0.0）
```

**根因**：I2S 配 `I2S_SLOT_MODE_MONO` 时，**RX 侧仍按 2 slot 一帧送数据**：

- ESP-IDF `i2s_std.c:125` `handle->total_slot = 2`；`active_slot = 1` 只影响 BCLK 计算
  （`clk_info->bclk = rate * total_slot * slot_bits`），**不改变数据布局**
- 每帧 = 2 个 `int16`，只有活动 slot 是真实采样，另一个被 `chan_cfg.auto_clear = true` 填 0
- 固件把交错数据直接当单声道写进 WAV → 时长翻倍、播放慢一半、录音上限缩水一半

**修复**：独立 `s_raw` 缓冲（`VOICE_MAX_RAW_BYTES = 640000`，PSRAM 优先）+ `voice_deinterleave()`，
探测前 2048 帧里 `lead_even` / `lead_odd` 非零计数自动选活动 slot（左右声道接反也能自适应）；
采集循环按整帧读（`want -= want % (2 * VOICE_I2S_SLOTS)`）防错位。

**修复后实测**：

| 请求时长 | 修复前 | 修复后 |
|---------|-------|-------|
| 2 秒 | 4096 ms | 2048 / 2048 / 2048 / 2112 / 2048 ms |
| 3 秒 | 6144 ms | 3008 / 3136 / 3072 ms |
| 6 秒 | 10000 ms（撞上限） | 6080 ms |

**防回归**：`test/voice-layout-contract-test.js` 25 项静态契约（断言 `i2s_channel_read` 必须写
`s_raw` 而**绝不能写 `s_pcm`**），CI 里没板子也能拦住「有人又把交错数据当单声道用」。

### 13.6 遗留缺口（登记未修）

`POST /api/voice/record` 的 `ok=true` **只表示命令写进了串口**，不代表板端接受：
固件 `voice_record_toggle()` 在 `s_uploading` 时直接拒绝并回 `cmd_ack(rid, "busy")`，
而服务端仍返回 `ok=true / accepted=true` —— **谎报**。

建议后续在 `sendCommand()` 后等待 ack 再定论，把 `accepted` 改成「板端确认」而非「写出口成功」。
本周不修（超出范围），已在 `test/manual/voice-hil.js` 第 ⑥ 段登记为已知缺口、不判失败 —— **登记不等于认可**。

> 完整说明（架构图、接口清单、失败分支表、取证过程、迁移判据）见
> [`docs/week5-voice.md`](docs/week5-voice.md)。

---

## 14. 第 6 周：让语音任务可以澄清与停止

### 14.1 本周问题的答案

> 用户说了一句含糊的话，或说到一半反悔，语音任务能不能停下来、能不能澄清，迟到的结果会不会突然冒出来？

**能，而且迟到结果一律丢弃。** 三条语义约定把这件事钉死：**一次发起 = 一个 `request_id`；取消即登记并清态；渲染前判 rid 不判「有没有结果」**。于是「取消后迟到的结果不得重新播放或触发动作」「新任务不被旧任务结果覆盖」两条当堂验证都能成立。

### 14.2 九阶段状态机

`recorded → transcribed → task_running → task_done → spoken`，终止 / 异常态 `asr_failed / silent / timeout / cancelled`。

- 状态可 `GET /api/voice/state` 读取，每次进入新阶段清掉上一轮失败原因
- `cancelled` 是**终点**：登记后任何同 rid 的后续结果都不再推进链路

### 14.3 取消、停止与迟到结果隔离

```
POST /api/voice/state {"stage":"cancelled"}   → {"stage":"cancelled","reason":"…"}
GET  /api/nl（同一 rid）                       → {"ok":false,"cancelled":true,"intent":"cancelled","reply":null,
                                                 "note":"这次链路已被取消，结果按规则丢弃（不播报、不执行）"}
```

服务端两条守卫（都是**线上验收抓出来的真缺陷**）：

```js
// ① 取消是终点：迟到的结果一律忽略
if (ridNow && stage !== 'cancelled' && isCancelled(ridNow)) {
  return { ok: true, ignored: true, reason: 'cancelled_request_id' };
}
// ② 只有当前链路还在进行中才拒绝新 rid；已终结的链路不能挡住新任务
const VOICE_IN_FLIGHT = new Set(['recorded','transcribed','task_running']);
```

- 停止口令：`VOICE_STOP_WORDS = /^(?:停(?:止|下|一下)?|取消|别播了|不用了|安静|闭嘴|够了)/`
- **备用路径**：页面保留文字停止按钮 `#btnVoiceStop` 与「回到待机」`#btnVoiceIdle`；喊停后进入 `cancelled`，未播完的内容不再播报

> ① 管迟到隔离，② 管新任务不被旧结果覆盖——两条缺一不可。

### 14.4 澄清：有限多轮上下文

| 步骤 | 实测 |
|------|------|
| 用户说「数据」 | `intent=ambiguous`，`clarify.options=[{1,query_last,查看上次数据},{2,collect_once,重新采集一次},{3,snapshot,拍一张看看}]`，`ttl_ms=30000` |
| 同一 session 回「第一个」 | `intent=query_last`、`clarify_used=true` |
| 换一个 session 回「第一个」 | 仍 `ambiguous`，不继承别的会话上下文 |

- 上下文 **30 秒 TTL**、**用一次即清**、按 `session_id` 绑定（存 localStorage），不做无限多轮

### 14.5 时序测量与如实缺口

`GET /api/voice/timings` → `{ok:true, count:1, recent:[…], p50:{to_first_feedback_ms:0, to_task_done_ms:3409}, inject_ms:0, cancelled_rids, clarify_sessions}`。

**如实说明**：`to_first_feedback_ms` 曾经**恒为 0**（`VOICE.t0` 与首次渲染同毫秒），已修为以「录音到站时刻」`received_at` 为基线。但课程要的「输入结束」是**用户说完话那一刻**，板端尚未上报 `capture_end_ms`，只能用「到站」近似——**串口 4~6 秒的误差与观测量级相当**。**这是仍未补齐的一半**，如实登记，不当作已达成。

### 14.6 语言交互版本 `lang-interaction v1`

| 项目 | 内容 |
|------|------|
| 版本号 | `lang-interaction v1`（第 6 周，2026-11-18 起） |
| 能力清单 | 澄清 / 取消 / 回到空闲 / 迟到结果丢弃 / 时序采集 |
| 语义约定 | 一次发起 = 一个 `request_id`；取消即登记并清态；渲染前判 rid 不判「有没有结果」 |

### 14.7 当堂验证、测试与交付物

| # | 当堂验证 | 保证 |
|---|----------|------|
| ① | 取消后迟到的结果**不得重新播放或触发动作** | `isCancelled(ridNow)` 守卫直接 `ignored:true` |
| ② | **新任务不被旧任务结果覆盖** | `VOICE_IN_FLIGHT` 只拦进行中的 rid，终结链路不挡新任务 |

- 延迟注入复现状态错误：`VOICE_LATENCY_MS` 环境变量或 `config.voiceLatencyMs`，**默认 0**（生产误碰不了）
- 测试：`test/voice-cancel-test.js`（63 项）；交付物另含正常 / 异常时序记录与语言交互版本说明
- 完整说明：[`docs/week6-voice.md`](docs/week6-voice.md)（249 行）

---

## 15. 第 7 周：按需获取一张环境图像

### 15.1 本周问题的答案

> 用户说「看一眼」，系统怎么证明这张图是**这一次**采到的，而不是上一次的旧图？

**只有真采到、且带本次 `shot_id` 的图像才算成功。** 改造前有真实缺陷：`POST /api/cam {action:"shot"}` 返回 `ok=true, ack_status="shot"` —— 这只表示「命令写进了串口」，**不表示拍到了**；抓拍失败时 `GET /api/cam/snapshot.jpg` 仍返回 `200 + 3525 字节旧图`，页面据此显示「已抓拍」。本周把「命令已发出」与「图像已采到」彻底分开。

### 15.2 四态状态机与采集记录

`requested → capturing → captured`，终止态 `blocked`（画面不可用）/ `failed`；**失败与遮挡必须清空画面**，不留旧帧冒充。

- 采集记录 `shot_id = shot-YYYYMMDD-HHMMSS-mmm-<4hex>`，落盘 `data/snapshots/events.ndjson` + `data/snapshots/<shot_id>.jpg`；`.gitignore` 已忽略快照目录，属**用户资产**，不进仓库
- 时间口径：`captured_at` 是 JPEG **到达服务端**的时刻，**不是传感器曝光时刻**；板端 `ts` 存为 `board_ts`，**2026-11-27 修复后已恢复非空**（见 §7 与 `docs/week7-snapshot.md`）

### 15.3 帧关联三条件与真机缺陷修复

不烧固件的前提下，用三条把「这一帧属于本次」钉死：

| 条件 | 实现 |
|------|------|
| 单飞 | 并发请求返回 `409 shot_in_progress` |
| 序号单调 | 板端帧序号必须递增 |
| 时间窗 | 15 秒内的帧才算本次 |

★ **真机抓到的真实缺陷（2026-11-25）**：板子重启后抓拍**永远失败**。`s_cam_seq` 是 RAM 变量，上电归零；服务端 `lastSeq` 从历史恢复为 2 → 重启后第一帧 `seq=1 <= 2` 被判 `stale_frame`，15 秒后 `failed`，而板端日志说「抓拍命令执行完毕：成功（耗时 194 ms）」。

**修复**：`observeBootSeq()` + `BOOT_SEQ_DROP = 1000` + `boot_seq` 持久化 + `lastSeqEpoch` 三态。**不能干脆关掉序号比较**，否则「上次图像不得冒充本次」就失守，只能**放过一次**。修后真机复验 `board_seq=2 boot_seq=842545` 正常 `captured`。

### 15.4 遮挡与有效性判定（如实写局限）

启发式用**字节熵 + 帧大小**。标定实测：

| 样本 | 字节 | 熵 |
|------|------|----|
| 实时帧 | 3636 | 7.485 |
| 全黑 | — | 0.000 |
| 全白 | — | 0.000 |
| 真实帧截断 | 1000 | 7.365 |
| 随机 | — | 7.968 |

阈值 `MIN_ENTROPY = 2.0`、`MIN_BYTES = 1500`。**局限如实写**：只能识别全黑 / 全白 / 纯噪点，**判不出「纸巾挡住但有纹理」或「拍到天花板」**。

### 15.5 触发条件与停止条件

| 触发 | 来源 |
|------|------|
| 页面按钮 | `trigger:'ui'` |
| 语音口令「看一眼」「拍一张」 | `intent='snapshot'` |
| 教学求助事件 | `trigger:'help'`，限频 60 秒 |

**停止条件**：离开摄像头页 60 秒无观众即停流；失败 3 次不自动重试；求助触发每 60 秒最多一次；**图像只存本机，不上传第三方**。

### 15.6 保留、接口与回放

- 保留：`SNAPSHOT_KEEP = 5`（`config.snapshotKeep` 可覆盖），超出删最旧并记 `pruned`
- `GET /api/cam/snapshot.jpg` **必须带 `?shot_id=`**：缺失 `400 shot_id_required`、不存在 `404 shot_not_found`、非 captured `409 shot_not_captured`；`GET /api/cam/shots` 列记录

**回放（备用路径）**三条规矩：回放**不改** `CAM.shot`（「本次」指向）、**必须标出**「正在回放历史图像…不是本次采集」、只读本地文件。真机验证回放前后 `CAM.shot` 不变。

### 15.7 当堂验证、测试与交付物

| # | 当堂验证 | 保证 |
|---|----------|------|
| ① | 上次成功图像**不得被标为本次采集成功** | 取图必须带本次 `shot_id`，非 captured 一律 409 |
| ② | 采集失败保持明确状态 | `blocked / failed` 清空画面，不显示旧图 |

- 真机实测（2026-11-25）：`shot-20261125-095747-679-0000` `captured` 4041B `board_seq=2 boot_seq=842545`；不带 `shot_id` 取图返回 `400 shot_id_required`
- 测试：`test/snapshot-store-test.js`（81 项）+ `test/snapshot-test.js`（74 项）
- 交付物：按需环境快照 + 带采集时间的输入样例 + 采集权限与失败记录
- 文档：[`docs/week7-snapshot.md`](docs/week7-snapshot.md)（355 行，含采集权限与失败记录表、回放章节）、[`docs/week7-snapshot-design.md`](docs/week7-snapshot-design.md)（94 行）

---
