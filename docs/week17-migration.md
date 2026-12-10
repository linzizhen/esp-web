# 第 17 周：完成改进与个人项目迁移

> 对应课程：第 17 周「完成改进与个人项目迁移（理论 1 + 实践 3 学时）」
> 日期：2026-12-10

## 一、本周问题与答案

**问题：本学期借助智能体自行开发的交互系统中，哪些模块能用于个人项目，自己能否解释并修改？**

答案：选一个**自包含、有测试、接口小**的模块迁移，并能在真实接口上跑通核心用例：

- **迁移模块**：`lib/source-status.js`（多源状态机：观测时间/接收时间、五态、陈旧判定、不补造位置）。
- **迁移载体**：`examples/personal-migration/`（模块副本 + 新输入源 `http-source.js` + 核心用例 `run-core-case.js`）。
- **为什么选它**：只依赖 Node 基础库、无硬件依赖、已有 27 项单元测试、接口只有 `observe/get/list/observations`。

## 二、代码解释（输入 → 状态 → 输出 → 失败处理）

| 环节 | 说明 |
|---|---|
| 输入 | 各来源的一次观测：`{source, observedAt, receivedAt, status, sample}`；`run-core-case` 里由 `http-source` 从 `GET /api/state` 取数 |
| 状态 | 内存按来源索引的观测序列 + 上限窗口；状态派生 `not_attempted / no_fix / success / stale / failed`；`last_fix` 保留上次有效位置 |
| 输出 | `get(source)` / `list()`：状态、观测时间、接收时间、数据年龄、样本、上次有效位置 |
| 失败处理 | 非法来源/状态返回 `{ok:false,error}`；数据超窗口 → `stale`；无成功观测 → 样本为空（**不补造坐标**）；文件尾行被截断则丢弃该行 |

## 三、实测（真实运行数据，非模拟）

在运行中的真实服务上跑核心用例（`node examples/personal-migration/run-core-case.js --cycles 4`）：

| 来源 | 状态 | 观测时间 | 接收时间 | 年龄 | 样本 |
|---|---|---|---|---|---|
| motion | success | 板端时间戳 | 服务端接收 | ~1.1 s | `{"acc_x_g":-0.2962}` |
| network | success | 同上 | 同上 | ~1.1 s | `{"rssi":-35,"transport":"serial"}` |
| position | **not_attempted** | — | — | — | `null`（无 GNSS 设备，不编造坐标） |

轮询 4 次、错误 0 次。同时期 `/api/state` 实测：`connected=true`、`temp=48.8`、`rssi=-41`、`seq=21655`。

## 四、独立完成的一处小修改（前后对照）

| 项 | 修改前 | 修改后 |
|---|---|---|
| 迁移副本的依赖 | 需要仓库 `lib/` 才能 require | 迁移目录内自带 `source-status.js` 副本，可独立运行、独立修改 |
| 证据 | 独立 require 时 `MODULE_NOT_FOUND` | `node examples/personal-migration/run-core-case.js` 正常输出三来源状态 |

## 五、当堂验证

| 要求 | 结果 |
|---|---|
| 能解释输入、状态、输出和一个失败处理 | ✅ 见第二节 |
| 独立完成一处小修改 | ✅ 迁移副本自包含（第四节前后对照） |

## 六、迁移可运行性（参考接口）

- 有真实服务时：直接对 `http://127.0.0.1:8080` 跑核心用例（已实测）。
- 无服务时：新增 `test/personal-migration-test.js`（10 项）用注入的假 `fetch` 验证同样逻辑，**不出网、不读真实数据**。

## 七、发布索引

- 新增文件：`examples/personal-migration/{source-status.js,http-source.js,run-core-case.js}`、`test/personal-migration-test.js`。
- 发布标签：`v1.7.0-week17`。

## 八、残余与待验（不掩盖）

1. **无 GNSS/位置设备**：位置源只有「未尝试」；有设备后按同接口注入真实观测即可。
2. 迁移示例只要求「一个可运行模块」（课程要求），不是完整产品；其余 UI 仍属本仓库。
3. 全套测试 65 个文件 / 1709 项（`npm test`）。
