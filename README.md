# Easy Convert AI

在浏览器或微信小程序里转换 PDF、Office 文档和图片。扫描件可导出为 Word、纯文本或可搜索 PDF。云端 OCR 需要登录，可能产生费用。初次试用可以先用普通 PDF 做一次旋转或拆分。

## 本机试用

安装 Docker Compose v2。在项目根目录将 [.env.example](.env.example) 复制为 `.env`，设置独立的 `JWT_SECRET` 和数据库密码，同时更新 `DATABASE_URL` 中的密码。已有环境先看[升级与恢复](DEPLOYMENT.md)。

```sh
docker compose up -d --build
```

打开[转换页面](http://localhost:3000)。如果任务一直排队，检查[服务健康状态](http://localhost:8000/health)是否为 `healthy`，再查看 `docker compose logs --tail=100 dispatcher worker`。

[交互式 API](http://localhost:8000/docs) · [部署、备份与恢复](DEPLOYMENT.md) · [自动检查](.github/workflows/release-check.yml)

## License

MIT
