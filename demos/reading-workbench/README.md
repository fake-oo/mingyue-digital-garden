# 读书系统使用说明

## 第一次接入微信读书

1. 打开[微信读书 Skill 官方页](https://weread.qq.com/r/weread-skills)。
2. 登录微信读书并复制以 `wrk-` 开头的 API Key。
3. 双击 `接入微信读书.cmd`，粘贴 API Key。
4. 重新打开一个 Codex 对话，让新环境变量生效。

也可以直接对 Codex 说：

```text
读取我的微信读书书架。
```

## 日常使用

搜索一本书：

```text
在微信读书搜索《书名》。
```

同步一本书：

```text
同步《书名》的目录、进度、划线和想法。
```

开始一周：

```text
根据我当前的问题评估这本书，并安排这一周怎么读。
```

每日打卡：

```text
今天读《书名》30 分钟，我的想法是……
```

生成卡片：

```text
把本周最重要的内容整理成 5 张知识卡片。
```

生成手机阅读文件：

双击 `生成手机卡片.cmd`。

## 数据位置

- 阅读数据：`reading-data`
- 每本书的数据：`reading-data/books/<bookId>`
- 阅读计划：`reading-data/books/<bookId>/plan.md`
- 同步笔记：`reading-data/books/<bookId>/notes.md`
- 知识卡片：`reading-data/cards`
- 手机卡片阅读器：`reading-data/mobile/cards.html`
- 阅读打卡：`reading-data/sessions.jsonl`
- 我的结构：`reading-data/user-maps/<bookId>.md`
- 陪读对话：`reading-data/chats/<bookId>.jsonl`
- 模型配置：`reading-data/agent-config.json`

## 阅读工作台

双击 `启动阅读工作台.cmd`，会在本机启动
`http://127.0.0.1:8765` 并打开浏览器。服务只监听本机，不会上传数据。

工作台右上角的“同步进度”会执行完整流程：

1. 重新读取微信读书进度、划线和想法。
2. 根据最新进度重算本周计划。
3. 重建工作台数据并刷新页面。

直接双击 `workbench/index.html` 仍然可以只读打开，但静态模式下按钮不能执行同步。
`停止阅读服务.cmd` 可以关闭本机服务。

工作台包含六个视图：

- 书架：显示所有已同步书籍，点击即可切换工作台。
- 总览：当前书籍、进度、阅读位置、今日任务和最近划线。
- 章节：搜索目录、筛选阅读状态、查看章节线索和个人划线。
- 摘要：按引言、PART 1、PART 2、PART 3 和结语切换结构化摘要。
- 结构图：查看全书主线、支线、质疑边界和节点说明。
- 闪卡：逐张翻面复习，记录“再想一次”或“记住了”。
- 陪读对话：围绕整本书、自己的结构草稿或当前闪卡继续追问。

闪卡翻面后可以“编辑我的理解”，也可以“围绕这张卡对话”。编辑会直接更新对应的
Markdown 卡片；“再想一次 / 记住了”只保存在当前浏览器的复习状态中。

微信读书同步或计划更新后，双击 `刷新阅读数据并打开.cmd` 重新生成工作台数据。

工作台中的“章节线索”和“AI 综合”摘要来自目录、阅读进度与划线；在未提供合法全文时，它们不是完整正文摘要。

合法 Markdown 全文的接入流程见 `全文接入说明.md`。接入并重建摘要后，来源会显示为“全文增强”。

## 我的结构与陪读 Agent

结构图视图分成两部分：

- 第一部分“我的创作”：在本地 Markdown 文本框中先写自己的中心问题、论点、证据、反例和行动。
- 第二部分“参考结构”：查看 AI 根据书籍数据整理的可点击结构图。

“我的结构”保存在 `reading-data/user-maps/<bookId>.md`。

陪读 Agent 使用 DeepSeek：

1. 双击 `配置DeepSeek.cmd`，输入 DeepSeek API Key。
2. 通过 `启动阅读工作台.cmd` 重新启动本机服务。
3. 在“陪读对话”中围绕整本书、结构草稿或某张闪卡聊天。

对话记录保存在 `reading-data/chats/<bookId>.jsonl`。每次回答时，系统只会发送
书籍摘要、相关划线、你的结构草稿、当前闪卡和最近对话给模型，不发送整本正文。
DeepSeek API Key 保存在 Windows 用户环境变量中，不写入项目文件。

## 手机上查看

### 方式一：Obsidian

把 `reading-data/cards` 放进一个 iCloud Obsidian 库。卡片的标题、标签和正文都能直接搜索。

### 方式二：单文件 HTML

把 `reading-data/mobile/cards.html` 放进 iCloud Drive，在 iPhone 上打开。文件不依赖网络和第三方库。

## 安全与版权

- API Key 只保存在当前 Windows 用户的环境变量中。
- 项目文件不保存 Key。
- 全文分析只使用合法 EPUB、PDF、公版书或图书馆允许使用的内容。
