# 部署、升级与恢复

## 选择部署方式

Web 服务从[本机试用](README.md)开始。对外开放时，在反向代理上配置 HTTPS 与上传限制，给 20 MiB 文件留出 multipart 开销。把 `NEXT_PUBLIC_API_URL` 设为浏览器可达的 API 地址后重建 Web。普通 Compose 若需要定期清理，另行调度 `docker compose run --rm --no-deps api python -m app.retention` 作为常驻进程。

仅部署微信小程序时，使用 [Linux 单机配置](deploy/singlehost/compose.yml)。准备 DNS、80/443 端口和微信合法域名。在根目录 `.env` 中配置数据库连接、独立的 JWT 密钥、`API_DOMAIN`、`WECHAT_APPID`、`WECHAT_SECRET` 和 `PADDLEOCR_ACCESS_TOKEN`。凭据留在运行环境。

```sh
docker compose --env-file .env -f deploy/singlehost/compose.yml config --quiet
docker compose --env-file .env -f deploy/singlehost/compose.yml up -d --build
```

在 `miniprogram/` 执行 `npm ci --ignore-scripts`，设置 `TARO_APP_API_BASE` 为正式 HTTPS 源站后执行 `npm run build:release`。在微信开发者工具导入 `dist/`。确认 AppID、隐私声明、云 OCR 数据处理告知及供应商预算。用真机核验登录、选文件、下载和删除。旧 CloudBase 镜像没有正式环境的验收记录。

## 升级与回退

1. 暂停新请求，等活动任务结束。停止写入，冷备 PostgreSQL、上传、游客和结果卷。替换旧 Worker 容器前，另存其中的 `/tmp/convert_*`。旧卷改属主前先备份，新镜像的应用账号为 UID/GID 10001。
2. 在副本上试迁移。保留旧结果时，复制文件到共享结果卷，并同步更新 `result_paths`。SQL 迁移无法搬运容器里的文件。
3. 在旧服务停止后迁移到所部署版本的 Alembic head，再启动同版本的 API、dispatcher、Worker 与清理进程。确认新任务能完成、下载和取消后再恢复流量。
4. 回退前核对备份后产生的任务与费用。优先恢复匹配版本的整套备份。降级受阻时保全结果列表、OCR 作业证据、日计数和待删除记录，避免截断或清空这些数据。

## 单机冷备与恢复演练

```sh
sh deploy/singlehost/backup.sh /absolute/backup-dir
sh deploy/singlehost/restore-check.sh /absolute/backup-dir/snapshot-name
```

备份会短暂停服。非默认环境可设置 `EC_ENV_FILE` 和 `EC_PROJECT_NAME`。把完整快照另存至受限的独立存储。演练使用隔离项目，保留恢复卷供检查，清理前核对脚本输出的项目名。生产恢复时先验证文件与数据库一致，再启用派发。

单机默认清理窗口为 24 小时。活动任务、权限隔离、OCR 待核对、删除重试和离线备份可能延长实际保留时间。单独确定备份保存期限。

## 需要人工核对的异常

- 遇到 `ERR_OCR_UNCERTAIN`，先核对供应商作业和账单，再决定是否重新处理。应用额度和供应商费用分开核算。
- 遇到 `ERR_ACCESS`，核对全部来源与创建者记录。仅凭首份文档无法还原历史归属或费用。
- 提交结果不明时，先比对数据库引用与备份，再处理疑似孤立文件。直接按目录年龄清理可能丢失已发布的结果。
