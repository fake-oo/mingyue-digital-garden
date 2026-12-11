# 我心如明月数字花园技术文档

版本：2.0  
更新日期：2026-12-09  
对应产品文档：`PRD.md`

## 1. 技术目标

V2 采用零框架依赖的 Node + 原生前端架构，满足以下要求：

- 页面、内容 API 和公开互动 API 由同一个 Node 服务提供。
- 不依赖第三方数据库，当前使用 JSON 文件持久化。
- 管理写操作需要服务端令牌验证。
- 公开访客可以点赞、评分、评价和提交协作建议。
- 内容和交互在小规模下保持可读、可维护。
- 桌面与移动端有明确响应式行为。
- 后续可以平滑迁移到 Astro、Next.js 或内容生成流程。

## 2. 技术选型

| 层级 | 方案 | 原因 |
| --- | --- | --- |
| 页面结构 | 原生 HTML5 | 语义清晰，无构建依赖 |
| 样式 | 原生 CSS | 足以覆盖当前复杂度，便于长期维护 |
| 交互 | 原生 JavaScript ES2020 | 无框架负担，浏览器兼容稳定 |
| 图标 | 本地 Lucide | 图标一致，离线可用 |
| 弹层 | 原生 `<dialog>` | 内置焦点和模态行为 |
| 搜索 | 前端内存索引 | 当前内容量小，无服务端成本 |
| 服务端 | Node.js 原生 `http` | 零第三方依赖，部署简单 |
| 持久化 | JSON 文件 | 当前单实例规模足够，便于备份与迁移 |
| 部署 | 带持久磁盘的 Node 主机 | 支持内容管理和多人公开互动 |

## 3. 目录结构

```text
digital-garden/
  index.html          页面结构与对话框
  styles.css          设计变量、布局、组件与响应式
  app.js              内容渲染、Markdown、管理工作台与互动
  server.js           静态资源、内容 API 与互动 API
  package.json        启动与检查脚本
  data/
    content.json      专题、项目、笔记和方法节点
    social.json       点赞、评价与协作建议
    backups/          内容自动备份
  demos/              随站点发布的三个项目示例
  PRD.md              产品需求文档
  TECHNICAL.md        技术文档
  AUTHORING.md        内容工作台说明
  README.md           启动与部署入口
  AGENTS.md           后续 agent 协作规范
  assets/
    hero-garden.png   品牌主视觉
    reading-workbench.png
    personal-os.png
    shijian-calendar.png
    lucide.min.js
```

## 4. 运行方式

### 4.1 本地启动

```powershell
cd "D:\Codex\我心如明月\digital-garden"
npm start
```

访问：

```text
http://127.0.0.1:4173
```

本地默认管理令牌：`mingyue-local-admin`。

### 4.2 环境变量

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
$env:MINGYUE_ADMIN_TOKEN = "替换为随机长令牌"
$env:MINGYUE_DATA_DIR = "D:\data\mingyue-garden"
npm start
```

`MINGYUE_DATA_DIR`必须位于持久磁盘。

## 5. 页面结构

```html
<header class="site-header">
<main>
  <section class="hero">
  <section class="manifesto-band">
  <section id="projects">
  <section id="knowledge">
  <section id="method">
  <section class="annual-band">
  <section id="about">
</main>
<footer>
<dialog id="project-dialog">
<dialog id="note-dialog">
<dialog id="topic-dialog">
<dialog id="proposal-dialog">
<dialog id="authoring-dialog">
<dialog id="search-dialog">
<dialog id="annual-dialog">
```

所有主要区块使用语义元素：

- `header` 承担导航。
- `main` 包含核心内容。
- `section` 使用唯一 `id` 作为锚点。
- 项目与笔记条目使用 `article`。
- 页脚使用 `footer`。

## 6. 前端数据模型

### 6.1 项目数据

```js
{
  id: "reading-system",
  title: "阅读工作台",
  subtitle: "把阅读变成可行动的反馈回路",
  year: "2026",
  category: "product",
  summary: "一句话摘要",
  description: "项目背景与设计判断",
  image: "assets/reading-workbench.png",
  imageAlt: "阅读工作台总览截图",
  tags: ["阅读", "知识管理", "AI"],
  demoUrl: "../reading-system/workbench/index.html",
  docUrl: "../reading-system/使用说明.md",
  codeUrl: "../reading-system/workbench/app.js",
  stack: ["HTML", "CSS", "JavaScript", "Python"],
  highlights: ["关键实现一", "关键实现二"]
}
```

### 6.2 笔记数据

```js
{
  id: "reading-feedback-loop",
  title: "阅读不是收藏，而是反馈回路",
  date: "2026-10",
  topic: "阅读系统",
  summary: "一句话摘要",
  content: ["段落一", "段落二"],
  tags: ["阅读", "行动", "复盘"]
}
```

### 6.3 时间线

时间线从项目和笔记数据中派生，避免重复维护三套内容。

```js
const timelineItems = [
  ...projects.map(toProjectTimelineItem),
  ...notes.map(toNoteTimelineItem)
].sort((a, b) => b.date.localeCompare(a.date));
```

## 7. 核心交互

### 7.1 项目筛选

1. 用户点击筛选按钮。
2. `app.js` 读取 `data-filter`。
3. 项目卡片根据 `data-category` 切换隐藏状态。
4. 更新按钮 `aria-selected`。
5. 保持筛选状态在当前页面内有效。

### 7.2 项目详情

1. 用户点击项目卡片的任一动作。
2. 根据 `data-project-id` 查找项目对象。
3. 将项目信息写入 `#project-dialog`。
4. 调用 `showModal()` 打开弹层。
5. 关闭后焦点返回原触发按钮。

### 7.3 搜索

1. 点击搜索按钮或按 `Ctrl/Cmd + K`、`/`。
2. 输入关键词后对项目和笔记执行小写包含匹配。
3. 匹配范围包括标题、摘要、标签和正文。
4. 结果项点击后打开对应弹层。

### 7.4 导航状态

- `IntersectionObserver` 监听主要区块。
- 当前可视区块对应导航项增加 `aria-current="page"`。
- 桌面端与移动端共用同一状态。

## 8. 样式架构

### 8.1 CSS 变量

设计变量集中在 `:root`：

```css
:root {
  --ink: #171613;
  --paper: #f2efe7;
  --paper-light: #fbf9f4;
  --red: #9d2528;
  --red-dark: #6f171a;
  --gold: #b18b50;
  --sage: #50645b;
  --line: #d6cfc2;
}
```

### 8.2 布局

- `.shell`：最大宽度 1180px 的内容容器。
- `.hero`：全宽背景，内部使用 `.shell` 限制内容宽度。
- `.project-grid`：桌面两列，首项跨两列。
- `.knowledge-layout`：左侧标题，右侧专题索引。
- `.timeline-layout`：左侧年份，右侧事件。
- `.annual-layout`：深色全宽内容带。

### 8.3 响应式断点

```css
@media (max-width: 1200px) { }
@media (max-width: 900px) { }
@media (max-width: 640px) { }
```

关键规则：

- 900px 以下隐藏桌面导航，显示菜单按钮。
- 900px 以下项目、知识、时间线全部改为单列。
- 640px 以下标题使用固定移动字号，不使用 `vw` 连续缩放。
- 移动端按钮允许换行，但每个按钮最小高度保持 44px。

## 9. 视觉资产

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| `hero-garden.png` | 项目内生成的位图主视觉 | 品牌首屏 |
| `reading-workbench.png` | 阅读工作台真实截图 | 项目展示 |
| `personal-os.png` | 个人运行系统真实截图 | 项目展示 |
| `shijian-calendar.png` | 时笺桌面日历真实截图 | 项目展示 |
| `lucide.min.js` | 本地 Lucide 包 | 图标 |

图片规则：

- 项目截图必须来自真实产品。
- 使用 `object-fit: cover` 保持固定视觉比例。
- 所有图片必须提供 `alt`。
- 不把图片作为唯一信息来源。

## 10. 性能策略

- 首屏主视觉使用单张压缩位图。
- 非首屏图片使用 `loading="lazy"`。
- 避免加载远程字体和第三方脚本。
- 动画只使用 `transform` 与 `opacity`。
- 原生搜索只在输入变化时处理当前少量文本。
- 当前资源总量预计小于 4MB。

## 11. 可访问性策略

- 提供跳至正文链接。
- 所有可交互元素使用 `button` 或 `a`。
- 图标按钮必须有 `aria-label`。
- 筛选按钮使用 `aria-selected`。
- 弹层使用原生 `dialog`。
- 图片使用准确 `alt`。
- 尊重 `prefers-reduced-motion`。
- 键盘焦点环不能移除。

## 12. 测试计划

### 12.1 自动检查

- HTML 文件可被浏览器解析。
- `app.js` 无语法错误。
- `styles.css` 中所有设计变量有实际使用。
- 通过 DOM 检查确认无控制台错误。

### 12.2 视觉检查

使用 Edge 或 Chromium 截取以下视口：

| 视口 | 尺寸 | 重点 |
| --- | --- | --- |
| Desktop | 1440 x 1000 | 首屏层级、双列项目 |
| Tablet | 768 x 1024 | 折叠导航、单列内容 |
| Mobile | 390 x 844 | 标题折行、按钮、搜索弹层 |

### 12.3 交互检查

- 项目筛选。
- 搜索打开、输入、无结果、结果跳转。
- 项目详情打开和关闭。
- 笔记详情打开和关闭。
- 移动导航打开、跳转、关闭。
- 年度回顾弹层。
- 键盘 `Escape` 关闭弹层。

## 13. 部署

### 13.1 Node 主机

1. 使用 Node.js 20 或更高版本。
2. 设置`MINGYUE_ADMIN_TOKEN`。
3. 为`data`目录挂载持久磁盘。
4. 启动`npm start`。
5. 通过反向代理提供 HTTPS。

### 13.2 反向代理要求

- 保留`x-admin-token`请求头。
- 允许最高 3MB 的 JSON 请求体。
- 不缓存`/api/`响应。
- 对评价、点赞和建议接口保留真实来源地址或正确设置`x-forwarded-for`。

## 14. 后续迁移

当项目与笔记超过 100 条，建议迁移到 Astro：

- Markdown 作为内容源。
- 内容集合生成项目、专题与时间线。
- 保留当前 CSS token 和视觉组件。
- 搜索迁移到 Pagefind 或服务端索引。

当前 `app.js` 中项目与笔记的数据结构已按可迁移形式组织，后续可迁移为 Markdown frontmatter。

## 15. V2 服务端架构

### 15.1 新增文件

```text
server.js              零依赖 Node HTTP 服务
package.json           启动与语法检查脚本
data/content.json      正式内容数据
data/social.json       点赞、评价与协作建议
data/backups/          内容保存前自动备份
README.md              启动与部署入口
AUTHORING.md           内容工作台使用说明
```

### 15.2 运行模型

- Node 服务同时托管页面、静态资源和 JSON API。
- 页面启动后读取`/api/content`与`/api/social`。
- 管理操作通过`x-admin-token`请求头验证。
- 内容写入以完整 JSON 提交，服务端校验结构后写盘。
- 写盘前自动复制当前`content.json`到备份目录。
- 公开互动与正文数据分离，避免评价写入影响内容结构。

### 15.3 API

| 方法 | 路径 | 权限 | 用途 |
| --- | --- | --- | --- |
| GET | `/api/health` | 公开 | 健康检查 |
| GET | `/api/content` | 公开 | 获取专题、项目、笔记与方法节点 |
| GET | `/api/social` | 公开 | 获取点赞与公开评价 |
| POST | `/api/likes` | 公开 | 点赞目标项目或笔记 |
| POST | `/api/comments` | 公开 | 发布评分与评价 |
| POST | `/api/proposals` | 公开 | 提交协作修订建议 |
| POST | `/api/admin/verify` | 管理 | 验证管理令牌 |
| GET | `/api/admin/social` | 管理 | 获取全部评价与建议 |
| PUT | `/api/admin/content` | 管理 | 保存完整内容 |
| PATCH | `/api/admin/proposals/:id` | 管理 | 采纳或拒绝建议 |
| PATCH | `/api/admin/comments/:id` | 管理 | 隐藏或恢复评价 |

### 15.4 数据结构

专题：

```json
{
  "id": "reading-system",
  "title": "阅读系统",
  "description": "专题说明",
  "order": 1,
  "groups": [
    { "id": "book-output", "title": "书籍与输出", "kind": "book" }
  ]
}
```

笔记：

```json
{
  "id": "reading-feedback-loop",
  "title": "阅读不是收藏，而是反馈回路",
  "date": "2026-10-27",
  "topicId": "reading-system",
  "groupId": "book-output",
  "kind": "book",
  "status": "evergreen",
  "author": "我心如明月",
  "source": "《体验派人生》",
  "summary": "一句话摘要",
  "tags": ["阅读", "行动"],
  "markdown": "## 正文"
}
```

### 15.5 Markdown

- 前端使用内置轻量解析器，避免加载第三方脚本。
- 支持标题、粗体、斜体、列表、引用、链接、图片、代码块和分隔线。
- 所有正文先进行 HTML 转义，再解析 Markdown。
- 链接拒绝`javascript:`、`data:`和`vbscript:`协议。
- 上传文件在客户端解析 frontmatter，用户确认后保存。

### 15.6 身份与安全

- 管理令牌通过环境变量`MINGYUE_ADMIN_TOKEN`配置。
- 默认令牌仅用于本地开发，公网部署必须替换。
- 令牌保存在`sessionStorage`，关闭标签页后清除。
- 服务端对公开写入接口执行频率限制。
- 点赞按浏览器客户端 ID 去重。
- 静态服务只开放页面、资源、三个示例，以及只读的`content.json`和`social.json`；备份目录不开放。

### 15.7 持久化约束

- `data/content.json`与`data/social.json`必须位于持久磁盘。
- Serverless 临时文件系统会在重启后丢失内容。
- 多实例部署需要把文件存储替换为共享数据库或对象存储后再启用写入。
- 当前版本适合单实例 Node 主机、VPS 或带持久磁盘的托管服务。

### 15.8 验证

已覆盖：

- 页面与 API 启动。
- 管理令牌验证。
- 评价、点赞和协作建议写入。
- 管理工作台读取协作数据。
- 内容 JSON 保存与自动备份。
- Markdown 弹层渲染。
- 桌面与移动端视觉检查。
