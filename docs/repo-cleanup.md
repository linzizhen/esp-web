# 仓库整理与清理

## 一键命令

```bash
npm run clean:dry   # 只统计，不删
npm run clean       # 执行清理
```

实现：[scripts/clean.js](../scripts/clean.js)（带路径越界保护，只删可重建/临时产物）。

## 清理范围（可重建 / 临时）

| 目标 | 说明 | 恢复方式 |
|---|---|---|
| `firmware/s3eye_imu_idf/build/` | ESP-IDF 构建产物（最大头） | `npm run firmware:build` |
| `firmware/s3eye_imu_idf/sdkconfig.old` | 旧配置备份 | 重新配置生成 |
| `data/.asr-tmp/` | 运行日志/中间文件 | 自动重建 |
| `data/records.ndjson.bak.*` | 旧 records 备份 | 无需 |
| `test/.test-data*` | 测试运行时临时 DATA_DIR | 测试自动重建 |
| `logs/` | 运行日志目录 | 自动重建 |

## 绝不删除（真实用户资产）

`data/records*.ndjson`（真实采集记录）、`data/snapshots/`（抓拍图）、`data/voice/`（录音 WAV，可能含人声）、
`data/sources/`（多源观测）、`data/vision/`、`data/preferences/`，以及 `config.local.json`、固件 `app_config.local.h`（含密钥，均被 gitignore）。

## 旧「旋转 records」精简（可选，默认 dry-run）

`data/records.<时间>.ndjson` 是真实的旋转采集记录（每个约 32MB）。若需瘦身：

```bash
npm run prune:records -- --days 30        # 预览（默认 dry-run，不删）
npm run prune:records:apply -- --days 30  # 执行删除
```

- **默认只预览**；只有显式 `--apply` 才删。
- 只匹配 `records.<YYYY-MM-DDTHH-MM-SS>.ndjson`，**绝不删活动 `records.ndjson`**、`.bak`、子目录。
- 按文件名内时间（缺失用 mtime）判断；`--days` < 1 拒绝。
- `--apply` 会在 `data/prune-manifests/` 写一份清单（已 gitignore）便于追溯。

## 其它卫生约定

- `node_modules/`、`firmware/managed_components/` 保留（运行/离线构建依赖）。
- 所有运行时/改备/构建产物均已在 `.gitignore`；`npm run clean` 后 `git status` 应保持干净。
