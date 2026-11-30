# 第 12 周设计规格：让用户纠错影响后续提醒

> 状态：待用户审阅（架构级路径的书面规格）
> 上游：第 9 周主动询问（确认/忽略/纠正/超时 + 去重/冷却）、第 10–11 周多源状态与上下文。日期：2026-11-30

---

## 1. 本周问题与目标

课程问题：**用户说「这次不用提醒」，系统怎样记住当前选择，又能恢复默认？**

目标：用**显式有限规则**把用户反馈落成「短期偏好」并影响后续提醒，同时**可查看、可撤回、可回退到默认**：

- **记住当前选择**：一旦用户说「不用提醒/忽略/稍后」，对**同一事件**（同一 key）在有效期内不再触发提醒；
- **能恢复默认**：一键「恢复默认」清空偏好；并能**回退到上一个配置版本**（配置版本化）；
- **不把保存反馈等同在线训练/自动学习**：只是受控的显式规则调整，不做自动个性化。

## 2. 反馈规则（有限、显式）

| 决策 | 语义 | 对后续提醒的影响 |
|---|---|---|
| `confirm`（确认） | 用户确认该事件 | 该事件 key **静默至重置**（不再重复提醒） |
| `correct`（纠正） | 用户给出正确信息 | 该事件 key **静默至重置** |
| `ignore`（忽略） | 本次忽略 | 该事件 key **静默至重置**（「这次不用提醒」等价此） |
| `later`（稍后） | 稍后再提醒 | 该事件 key **snooze 到 now+ttl**（默认 5 分钟），到期后恢复 |
| `restore_default`（恢复默认） | 清空本轮偏好 | 所有静默/snooze 清空 |

事件 key：如 `vision_ask:<reason>`（视觉主动询问按原因归类）。同一事件**重放**命中静默 → 不重复触发。

## 3. 配置版本与回退

- 每次反馈/恢复/回退都生成一条**版本快照** `{version, at, action, key, prefs}`（追加写入 `data/preferences/versions.ndjson`，gitignore）。
- `current` 指向最新版本；`rollback(version)` 把该版本 prefs 作为**新版本**写回（记录 `action:'rollback', from:<version>`），可继续回退。
- 偏好只存**显式规则结果**，不含模型训练；文档如实标注「非在线训练」。

## 4. 与主动询问（第 9 周）的闭环

- **触发前**：`/api/vision/infer` 生成待询问时，先用 `preferences.isSuppressed('vision_ask:'+reason)` 判断；命中则**不弹询问**（计入 `suppressedHits`）。
- **反馈后**：`/api/vision/ask/respond` 决策为 `ignore`/`confirm`/`correct` 时，同时写入偏好（按 reason 静默）；`later` 写 snooze。
- 当堂①「同一事件重放不重复触发提醒」②「用户关闭后不继续打扰」由此落实。

## 5. 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/preferences` | 当前版本 + 偏好 + 版本列表 + 统计（attempts/suppressedHits/dedup） |
| POST | `/api/preferences/feedback` | `{event_key, decision, ttl_ms?, note?}` → 生成新版本，返回 prefs |
| POST | `/api/preferences/rollback` | `{version}` → 回退到该版本（记为新版本） |
| POST | `/api/preferences/reset` | 恢复默认（清空） |

## 6. 前端：偏好页

新增「偏好」页（`data-page=prefs`）：
- 当前版本、静默事件列表（含到期时间/永久）、snooze 列表；
- 按钮：**恢复默认**、**回退上一版**；一张「反馈事件（回放/演示）」表单（event_key + 决策 + ttl）；
- 统计：提醒尝试 vs 被静默命中（展示「修改前后重复提醒次数」对照）。

## 7. 当堂验证与测试

- 单元（`test/preferences-test.js`）：五类规则生效；`isSuppressed` 命中/到期；版本化 + 回退 + 重置；同事件重放第二次被抑制（重复次数 2→1）。
- 接口（`test/preferences-api-test.js`）：feedback→get→rollback→reset 全链；ask 集成：ignore 后同 reason 再 infer 不弹询问；问询在静默期被抑制。
- 前端契约（`test/preferences-ui-test.js`）：页面元素、恢复默认/回退按钮、版本展示、统计。

## 8. 备用路径

- 全程显式规则完成，**自动个性化不列为必做**。
- 无硬件依赖；用第 10 周回放注入事件 + 偏好反馈复现「前后对照」。

## 9. 文件与测试计划

| 文件 | 动作 |
|---|---|
| `lib/preferences.js` | 新增：版本化偏好 + 五类反馈 + 静默查询 + 回退/重置 + 统计 |
| `server.js` | `/api/preferences*`；`/api/vision/infer` 触发前静默门；`ask/respond` 写偏好 |
| `public/{app.js,index.html,style.css}` | 新增「偏好」页 |
| `test/preferences-test.js` / `preferences-api-test.js` / `preferences-ui-test.js` | 新增（先红后绿） |
| `docs/week12-preferences.md` | 完成记录 + 前后对照 + 迁移说明 |

先红后绿；隔离实例；全套持续全绿；每周按 Git Flow 提交并发布带 `-weekN` 标签。
