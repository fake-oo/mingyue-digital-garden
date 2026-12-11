# 我心如明月数字花园

一个支持 Markdown 写作、专题下钻、项目自主排布、公开评价与协作建议的个人数字花园。

固定在线预览：

```text
https://fake-oo.github.io/mingyue-digital-garden/
```

GitHub 仓库：

```text
https://github.com/fake-oo/mingyue-digital-garden
```

## 启动

环境要求：Node.js 20 或更高版本。

```powershell
cd "D:\Codex\我心如明月\digital-garden"
npm start
```

访问：

```text
http://127.0.0.1:4173
```

本地默认管理令牌：

```text
mingyue-local-admin
```

点击页面右上角钢笔图标，或访问：

```text
http://127.0.0.1:4173/?studio=notes
```

## 正式部署

部署前必须设置新的管理令牌：

```powershell
$env:MINGYUE_ADMIN_TOKEN = "替换为足够长的随机字符串"
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
npm start
```

可选环境变量：

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 服务监听地址 |
| `PORT` | `4173` | 服务端口 |
| `MINGYUE_ADMIN_TOKEN` | 本地默认令牌 | 内容管理令牌 |
| `MINGYUE_DATA_DIR` | `digital-garden/data` | 内容与互动数据目录 |

可部署到带持久磁盘的 Node 主机、Railway、Render、Fly.io 或 VPS。不要直接部署到没有持久磁盘的临时容器，否则`content.json`与`social.json`会在重启后丢失。

## Vercel

Vercel 可以直接部署页面与项目示例。由于 Vercel Serverless 文件系统不可持久写入，当前 `server.js` 的在线写入、点赞和评价 API 不会在纯 Vercel 静态部署中保持跨用户同步。

纯 Vercel 部署时页面会自动回退到`data/content.json`与`data/social.json`，以只读展示模式运行。需要共享写入时，应接入 Vercel Blob、PostgreSQL、KV，或把 Node 服务部署到带持久磁盘的主机。

## 数据文件

- `data/content.json`：专题、项目、笔记、方法节点。
- `data/social.json`：点赞、评价和协作建议。
- `data/backups/`：每次内容保存前生成的自动备份。
- `demos/`：三个随站点一起发布的项目示例。

## 页面入口

- `/`：数字花园首页。
- `/?view=knowledge`：只显示知识专题。
- `/?view=method`：只显示方法与时间线。
- `/?note=reading-feedback-loop`：直接打开指定笔记。
- `/?project=reading-system`：直接打开指定项目。
- `/?studio=notes`：打开内容工作台。

## 常用命令

```powershell
npm start
npm run check
```

`npm run check` 会检查前端与服务端 JavaScript 语法。

## 相关文档

- `PRD.md`：产品需求与验收标准。
- `TECHNICAL.md`：技术架构、API 与部署说明。
- `AUTHORING.md`：上传 Markdown、编辑项目和协作审核流程。
- `AGENTS.md`：后续 agent 协作规范。
