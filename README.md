# 一句话做视频 · 提示词工具站

把一句话改成大气的 10 秒短视频提示词（大远景 / 三层画面 / 点名细节 / 氛围光线 / 负面词），并接单。抖音号「我是muse」（ID 54822716668）。

提示词增强是**规则式**的（`server.js` 里的场景模板），不调用任何外部 AI API，不需要 API Key。

## 本地运行

```bash
node server.js
# 打开 http://localhost:3000
```

无外部依赖，不需要 `npm install`。常驻内存约 20–30MB。

## 接口

- `GET /` 首页
- `GET /api/health` → `{"ok":true}`
- `POST /api/enhance` `{ "input": "清晨的菜市场热闹起来了" }` → `{ "prompt": "...", "added": [...] }`
- `POST /api/order` `{ "name": "...", "contact": "...", "need": "...", "service": "提示词定制" }` → `{ "ok": true, "id": ... }`
- `GET /api/orders` → `{ "count": N }`

## 接单保存

接单表单提交后保存到服务器本地文件 `data/orders.json`，每条一条记录：

```json
{ "id": 1797..., "created_at": "2026-12-16T...Z", "name": "...", "contact": "...", "need": "...", "service": "提示词定制" }
```

不发邮件、不发短信。部署后定期在 Cloady 文件/终端里查看 `data/orders.json`，或在服务器上加一个查看接口（目前只提供计数接口 `/api/orders`，不直接暴露客户联系方式）。

注意：`data/` 在容器里是可写目录；Cloady 免费档磁盘 5GB，订单文件很小，不用担心。容器重建会丢订单——正式接单量大了以后再改成数据库。

## 部署到 Cloady（免费档）

1. 把本目录推到一个 Git 仓库（GitHub / GitLab 等），或在 Cloady 里选 Docker 部署并上传本目录。
2. Cloady 控制台：打开德国 EU1 的免费工作区 **free-tier-2**（不要用日本 JPN1 的 workspace-b2x558，那个免费只有 1 个月试用）。
   仪表盘：https://cloady.com/w/free-tier-2/eu1/production
3. 新建应用 → 选择 Docker → 指向本仓库 / 上传 Dockerfile。
4. 端口：应用监听环境变量 `PORT`（Cloady 会注入），Dockerfile 已 `EXPOSE 3000`，启动命令 `node server.js`。
5. 资源：免费档 0.5 vCPU / 1GB RAM / 5GB 磁盘 / 10GB 流量。注意每月上限 4 CPU-hours + 360 GB-hours：轻量应用（常驻约 0.05–0.1GB 内存）可以整月跑；不要在上面跑重任务。
6. 7 天无访问会暂停，访问后自动唤醒。

## 文件

- `server.js` — 纯 Node HTTP 服务 + 规则增强 + 接单保存
- `public/index.html` — 单页前端
- `package.json` — 无依赖
- `Dockerfile` — node:20-alpine
- `.dockerignore`
- `data/orders.json` — 接单数据（运行时生成，不进镜像）
