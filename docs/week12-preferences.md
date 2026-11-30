# 第 12 周：让用户纠错影响后续提醒

> 对应课程：第 12 周「让用户纠错影响后续提醒（理论 1 + 实践 3 学时）」
> 设计规格：[week12-preferences-design.md](week12-preferences-design.md)（先设计后实现）
> 完成日期：2026-11-30

## 一、本周问题与答案

**问题：用户说「这次不用提醒」，系统怎样记住当前选择，又能恢复默认？**

答案：用**显式有限规则**把用户反馈落成**版本化偏好**：

- **记住当前选择**：`ignore`（=这次不用提醒）/`confirm`/`correct` 对同一 `eventKey` **静默至重置**；`later` 稍后（snooze 到期恢复）。
- **能恢复默认**：一键「恢复默认」清空；并能**回退到上一配置版本**。
- **不是自动学习**：只保存显式选择，不做在线训练或自动个性化。

## 二、反馈规则（有限、显式）

| 决策 | 语义 | 对后续提醒 |
|---|---|---|
| `confirm` 确认 | 用户确认该事件 | 该 key 静默至重置 |
| `correct` 纠正 | 给出正确信息 | 该 key 静默至重置 |
| `ignore` 忽略 | 本次忽略（=这次不用提醒） | 该 key 静默至重置 |
| `later` 稍后 | 稍后再提醒 | snooze 到 `now+ttl`（默认 5 分钟），到期恢复 |
| `restore_default` | 清空本轮偏好 | 全部静默/snooze 清空 |

## 三、版本与回退

- 每次反馈/回退/恢复生成一条版本快照 `{version, at, action, key, prefs}`（`data/preferences/versions.ndjson`，gitignore）。
- `rollback(version)` 把该版本 prefs 作为新版本写回（`action:'rollback'`），可继续回退。

## 四、与第 9 周主动询问的闭环

- **触发前**：`/api/vision/infer` 生成待询问后先查 `preferences.isSuppressed('vision_ask:'+ask.reason)`；命中则取消该 pending 询问并返回 `ask=null, reason=preference_suppressed`（不再打扰）。
- **反馈后**：`/api/vision/ask/respond`（含语音路径）在**显式 `remember=true`（这次不用提醒）** 且决策为 confirm/correct/ignore/later 时，才写入偏好（按 reason 静默/snooze）；普通「忽略本次」不写偏好，保留第 9 周「冷却后可再问」的语义。

## 五、当堂验证（测试锁死）

| 验证项 | 结果 |
|---|---|
| 同一事件重放不重复触发提醒 | 未设偏好两次都提醒（shown 2）；设 ignore 后重放两次均被静默（suppressed 2） |
| 用户关闭后不继续打扰 | ignore 后 `isSuppressed` 命中 → infer 不再弹询问 |
| 能查看并清除本轮偏好 | `GET /api/preferences` 可见静默列表；`reset` 清空 |
| 配置变化和回退记录 | 版本快照 + `rollback` 记录 |

## 六、前后对照

- **重复提醒次数**：同一事件连续两次 → 偏好前 **2 次都提醒**；ignore 后 **0 次提醒（2 次被静默）**。
- **任务结果增量**：偏好生效后 `suppressedHits` 增加、用户不再被同原因重复打扰；恢复默认后回到默认提醒。

## 七、接口与页面

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/preferences` | 当前版本 + 偏好 + 版本列表 + 统计 |
| POST | `/api/preferences/feedback` | `{event_key, decision, ttl_ms}` |
| POST | `/api/preferences/rollback` | `{version}` |
| POST | `/api/preferences/reset` | 恢复默认 |

前端新增「偏好」页：当前静默、反馈表单（ignore/confirm/correct/later）、恢复默认/回退上一版、版本与统计。

## 八、测试与文件

- 新增测试：`test/preferences-test.js`（20）、`test/preferences-api-test.js`（19，隔离实例）、`test/preferences-ui-test.js`（23）。
- 全套：**55 个测试文件 / 1549 项断言全通过**（实跑）。
- 新增/改动：`lib/preferences.js`、`server.js`（`/api/preferences*` + 询问闭环）、`public/{app.js,index.html,style.css}`（「偏好」页）、`.gitignore`。

## 九、迁移：个人项目里用户可见、可撤回的偏好设置

- 迁移模块：**版本化偏好 + 静默/稍后 + 恢复默认/回退**。
- 示例：把「总是弹同一条提醒」改成「用户点『这次不用提醒』后，该事件不再弹；设置页可查看并一键恢复默认」——用户可见、可撤回。

## 十、残余（不掩盖）

1. 事件 key 目前按「询问原因」归类（`vision_ask:<reason>`）；更细粒度按事件指纹可后续扩展。
2. 自动个性化/在线学习**不做**（课程不列为必做）。
