# Telegram Bunny Bot

Telegram Bot，支持两项能力：

1. 把 Telegram `video` 消息上传到 Bunny Stream
2. 独立的视频封面提取工具，支持 `ffmpeg 第一帧` 和 `Telegram 缩略图`

## 功能概览

- 白名单用户访问
- 使用自建 Local Bot API Server，支持大视频
- 上传任务异步并发处理，默认上传并发 `5`
- Telegram 内联按钮在线调整上传并发
- 每个上传任务单独显示状态与进度
- 最近任务只保留最近 `100` 条
- 已完成任务支持一键复制 HLS 地址
- 独立“视频封面获取”模式，不写入 Bunny，不进入上传历史
- 封面来源支持在线切换：
  - `Telegram 缩略图`：直接下载到内存 Buffer 后回传，不落磁盘
  - `ffmpeg 第一帧`：会短暂写入临时文件，发送后自动清理
- Docker Compose 部署
- GitHub Actions 构建 GHCR 镜像
- Watchtower 自动拉新更新

## 命令

- `/start`：主菜单
- `/recent`：最近 100 条上传任务
- `/settings`：上传并发设置

## 标题规则

- caption 中存在 `#编号xxx` 时，使用第一个 `#编号xxx`
- caption 中不存在 `#编号xxx` 时，使用整段 caption
- caption 为空时拒绝上传

## 限制

- 当前版本只支持 Telegram `video`
- 当前版本只支持私聊
- 当前版本不支持 Telegram 消息链接取封面
- 当前版本不支持任意网页视频链接取封面

## 环境变量

复制 `.env.example` 为 `.env` 并填写：

- `TELEGRAM_BOT_TOKEN`：Bot Token
- `TELEGRAM_ALLOWED_USER_IDS`：白名单用户 ID，逗号分隔
- `TELEGRAM_API_ID` / `TELEGRAM_API_HASH`：自建 Bot API 所需
- `BUNNY_STREAM_LIBRARY_ID`：Bunny Stream Library ID
- `BUNNY_STREAM_ACCESS_KEY`：Bunny Stream Access Key
- `BUNNY_PULL_ZONE_HOST`：Pull Zone Host，例如 `vz-12345678`

## 部署

### 1. 准备配置

```bash
cp .env.example .env
```

### 2. 首次切换到自建 Local Bot API

在第一次切换到本地 Bot API 前，建议先调用一次官方 `logOut`：

```text
https://api.telegram.org/bot<YOUR_BOT_TOKEN>/logOut
```

### 3. 启动

```bash
docker compose up -d --build
```

### 3.1 数据目录

当前 Docker Compose 使用的是**项目内目录绑定挂载**，不是 Docker 命名卷。

- 应用数据目录：`./.data/app`
- SQLite 数据库：`./.data/app/app.sqlite`
- 应用临时目录：`./.data/app/tmp`
- Local Bot API 数据目录：`./.data/telegram-bot-api`

这样你可以直接在当前项目目录里查看和备份数据。

### 4. 查看日志

```bash
docker compose logs -f app
docker compose logs -f telegram-bot-api
```

## 自动更新

### GitHub Actions

- 推送到 `main` 会自动构建并推送镜像到 `ghcr.io/<owner>/<repo>`
- 也可以手动触发 `docker-image` workflow

### Watchtower

- `docker-compose.yml` 已内置 `watchtower`
- 当 GHCR 上出现新镜像时，会自动拉新并重建 `app`

## 目录说明

```text
src/
  bot.ts                         Telegram 交互入口
  config.ts                      环境变量解析
  integrations/                  Bunny 与 Telegram 文件适配
  services/                      上传处理、封面提取、通知
  storage/                       SQLite 仓库
  ui/                            Telegram 文本与内联键盘渲染
tests/
  ...                            核心行为测试
```

## 本地验证

```bash
npm install
npm test
npm run build
```

## 参考资料

- [Bunny Upload Video](https://docs.bunny.net/api-reference/stream/manage-videos/upload-video)
- [Bunny Create Video](https://docs.bunny.net/api-reference/stream/manage-videos/create-video)
- [Bunny Stream Storage Structure](https://docs.bunny.net/docs/stream-video-storage-structure)
- [Telegram Bot API](https://core.telegram.org/bots/api)
- [aiogram/telegram-bot-api Docker Image](https://github.com/aiogram/telegram-bot-api)
