# 第 10 周：区分传感器观测与当前状态

> 对应课程：第 10 周「区分传感器观测与当前状态（理论 2 + 实践 2 学时）」
> 设计规格：[week10-sources-design.md](week10-sources-design.md)（先设计后实现）
> 完成日期：2026-11-30

## 一、本周问题与答案

**问题：定位、运动和网络信息不是同时到达，怎样避免把旧数据当成当前状态？**

答案：**给每个来源独立建模「状态 + 观测时间 + 接收时间 + 数据年龄」**，把「观测」和「当前状态」分开：

- 状态区分：**未尝试 / 无有效解(no_fix) / 成功 / 陈旧 / 失败**；
- **数据年龄按观测时间算**：补传/迟到的旧数据会显示为「陈旧」，不会被当成「刚刚」；
- **无有效解不是设备故障**：GNSS `no_fix` 是独立状态，文案不写「设备故障」；
- **无证据不补造**：没有有效位置就留空，页面不渲染任何坐标；
- **保留上次有效位置**与本次状态并列，用于「有旧位置但本次 no_fix」对照。

## 二、三来源

| 来源 | 现实性 | 数据 | 更新方式 |
|---|---|---|---|
| `motion` 运动/惯性 | 真实板端 QMA7981 | acc x/y/z (g) | 板端帧到达即更新，observed=板端时间戳 |
| `network` 网络 | 真实板端 | rssi、transport | 板端帧到达即更新 |
| `position` 定位/GNSS | **无 GNSS 硬件** | lat/lon/label（仅有解时） | 回放注入（明确标 replay），默认未尝试 |

## 三、实测证据（2026-11-30 真机 + 回放）

- 真实板端持续上报后，多源页显示：`motion: success（acc(-0.29, -0.57, -0.77) g，年龄 15ms）`、`network: success（rssi -39 dBm · serial）`、`position: not_attempted`（无 GNSS 硬件，明确标注）。
- 注入「旧位置」(`observed_at = 现在-120s`) → position 判 **stale**，并保留 `last_fix = 31.2304,121.4737`（观测于约 124.7 s 前）。
- 注入本次 `no_fix` → position 状态 **无有效解**，当前样本为空；页面同时显示「上次有效位置（旧）· 本次：无有效解」——即「有旧位置但本次 no_fix」。
- 此时 `network=success` 而 `position=no_fix`，页面顶部提示「**网络在线（rssi -39），但位置未更新；两者独立，不能把旧位置当当前**」。
- 补传旧数据 age 按 `observed_at` 计算（≈120s → stale），不冒充新鲜。

## 四、接口与配置

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/sources` | 三来源状态、观测/接收时间、age、样本、position.last_fix |
| POST | `/api/sources/observe` | **仅 position 回放教学**：`{source,status,observed_at,lat?,lon?}`；motion/network 拒绝注入 |
| GET | `/api/sources/observations` | 最近原始观测（含两时间） |

配置：`config.json` 的 `sourcesStaleMs = {motion:2000, network:8000, position:60000}`。原始观测写 `data/sources/observations.ndjson`（gitignore）。

## 五、需求逐条落地

| 课程要求 | 落地 |
|---|---|
| 独立采集、观测与接收时间 | 每来源记 `observed_at` 与 `received_at` |
| 区分未尝试/失败/成功/陈旧 | 状态机五态（含 no_fix） |
| 各来源独立状态与数据年龄 | 多源页每源一卡，年龄 2s 刷新 |
| 有旧位置但本次 no_fix / 网络在线但位置未更新 | 页面并列 last_fix 与当前状态 + 顶部对比提示 |
| 保留原始观测 | `/api/sources/observations` + ndjson |
| 当堂①补传按原观测时间 | age 用 observed_at（测试断言） |
| 当堂②no_fix 不写设备故障 | 独立 no_fix 状态（测试断言） |
| 当堂③无证据不补造位置 | sample/last_fix 为空、UI 不渲染坐标 |
| 备用：缺源用回放；真实源现场复验 | position 回放；motion/network 真机现场复验 |

## 六、测试与文件

- 新增测试：`test/source-status-test.js`（27）、`test/sources-api-test.js`（20，隔离实例）、`test/sources-ui-test.js`（21）。
- 全套：**49 个测试文件 / 1425 项断言全通过**（实跑）。
- 新增/改动：`lib/source-status.js`、`server.js`（板端帧更新两源 + `/api/sources*`）、`public/{app.js,index.html,style.css}`（「多源」页）、`config.json`、`.gitignore`。

## 七、残余与缺项（不掩盖）

1. **无 GNSS 硬件**：`position` 为回放教学源，明确标注；真实定位需接入 GNSS 模组后按同接口注入真实观测即可。
2. **网络在线 ≠ 位置更新**：属正常语义，页面已明确区分，不代表故障。

## 八、迁移：个人项目的数据过期/来源缺失处理

- 迁移模块：**来源独立状态 + 数据年龄 + 陈旧判定 + 缺失源明确标注**。
- 验证任务：① 某来源数据过期 → 显示「陈旧」且不当作当前；② 某来源缺失 → 显示「未尝试/无有效解」，不补造。
