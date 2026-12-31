<h1 align="center">
  <img src="./public/logo.svg" width="80" alt="Logo" /><br/>
  Jay's Blog
</h1>

<div align="center">
  <p>
    <b>简体中文</b> | <a href="README.en.md">English</a> | <a href="README.ja.md">日本語</a>
  </p>
</div>

<div align="center">
  <h3 align="center">A Modern, Minimalist Digital Garden</h3>
  <p align="center">
    用心感受生活的温度，用代码构建数字的花园。
  </p>
  
  <p align="center">
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-black?style=flat&logo=next.js" alt="Next.js" /></a>
    <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-DB-3ECF8E?style=flat&logo=supabase" alt="Supabase" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/TailwindCSS-v4-38B2AC?style=flat&logo=tailwind-css" alt="Tailwind CSS" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-Ready-3178C6?style=flat&logo=typescript" alt="TypeScript" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat" alt="License: MIT" /></a>
    <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat" alt="PRs Welcome" /></a>
  </p>
</div>

---

## 🖥️ 在线体验 (Live Preview)

**[Suzi Jay 阅读站](https://blog.suzijay.com/)** · [全部文章](https://blog.suzijay.com/post/) · [历史归档](https://blog.suzijay.com/archive/) · [经典版](https://classic.suzijay.com/) · [站长登录](https://blog.suzijay.com/dashboard) · [维护指南](docs/MAINTENANCE.md)

在线站点可体验首页、文章阅读、响应式布局及深浅色主题。交互演示与实现详解：[圆形扩散主题切换（含动图）](https://www.lunalbl.com/post/100022)。后台编辑和管理功能需在自己的部署中体验，不提供公开管理账号。

## 📖 项目简介 (Introduction)

本仓库包含 **Suzi Jay 阅读站** 和 **Jay's Blog 经典版**。两站共用 Supabase 中的文章、评论和作者资料。作者在**Next.js 16 (App Router)** 后台写作和发布，公开读取接口用 Astro 模板生成页面，Cloudflare 短时缓存。发文、归档、撤下、改栏目和站点设置都不需要重新部署。

本地维护请看[工作台指南](docs/reader.md#本地工作台)。首次运行 `npm run reader:demo` 准备公开素材，之后用 `npm run studio:demo` 同时启动 [管理台](http://127.0.0.1:3100/dashboard) 和 [阅读站](http://127.0.0.1:4322/)。两端共享独立数据，不连接正式账号或发布服务。在[访问统计](http://127.0.0.1:3100/dashboard/stats)查看新版阅读站的匿名汇总。支持本地 [MCP 送审](docs/ai-publishing.md)，新稿和修订由站长在后台核对后发布。

新版支持按标签、年份和全文检索，提供碎片、相册、友人和留言簿。文章保留 `/post/100024` 这样的公开地址。读者可以切换到同一篇文章的经典版。评论、登录、分享卡片和赞赏按需打开。两站的本地运行、部署与回退步骤见[阅读站指南](docs/reader.md)。

## ✨ 核心特性 (Features)

### 🎨 阅读体验
- 桌面端使用跟随章节展开的左侧目录，手机端可折叠目录。阅读站使用霞鹜文楷标题、浅纸色与深咖灰两套主题。
- 中文、英文和日文界面共享公开内容，缺少译文时显示中文原文。同语言的栏目切换复用顶栏，图片与全文索引按需加载。
- 读者可以从同一篇文章切换到经典版，继续使用原有评论、登录、分享和赞赏。

### ✍️ 强大的写作系统
- **双模编辑器**: 基于 Tiptap 构建，支持 **所见即所得 (WYSIWYG)** 与 **Markdown 源码** 双向切换。
- **智能辅助**: 支持图片粘贴自动上传、拖拽排序、智能目录生成。
- **内容变现**: 集成了作者个人名片页设置与打赏码配置（支持微信/支付宝打赏）。

### 🛡️ 坚实的技术架构
- **全栈类型安全**: TypeScript + Supabase 生成类型，确保前后端数据链路安全。
- **登录与互动**　站长登录后可管理内容。读者可通过 GitHub 或邮箱参与评论，经典版保留个人资料。
- **高性能**: Next.js 服务端组件 (RSC)、服务端 Markdown、流式评论与按需资源加载；基线和回归标准见 [页面加载性能与服务端边界](docs/performance.md)。
- **[搜索与引用](docs/reader.md#搜索与引用)** 支持预览和手填摘要。发布后自动更新站点地图、三语规范链接和文章结构化数据。公开归档保留原网址。

## ⚡ 性能优化 (Performance)

通过服务端 Markdown 渲染、按需加载和 Server/Client 模块边界治理，减少公开页面的客户端资源负担。

| 指标 | 优化前 | 优化后 | 变化 |
| :--- | ---: | ---: | ---: |
| 首页 JavaScript（gzip） | 353,499 B | 315,067 B | −10.9% |
| 文章详情客户端引用资源（raw） | 8,533,843 B | 574,479 B | −93.3% |

数据为 2026-08-03 记录的同口径构建基线，不代表页面加载时间或当前版本实测结果。实现细节及回归标准见 [性能文档](docs/performance.md)。

## 🛠️ 技术栈 (Tech Stack)

- **阅读站** 使用 [Astro](https://astro.build/) 在现有 Next.js 服务中渲染，Pages 提供资源和边缘缓存。
- **经典版与后台** 使用 [Next.js 16](https://nextjs.org/) App Router。
- **语言**: TypeScript
- **样式**: [Tailwind CSS 4](https://tailwindcss.com/)
- **组件库**: [shadcn/ui](https://ui.shadcn.com/)
- **动画**: [Framer Motion](https://www.framer.com/motion/)
- **数据库/认证**: [Supabase](https://supabase.com/) (PostgreSQL)
- **编辑器**: [Tiptap](https://tiptap.dev/)

## 🚀 快速开始 (Quick Start)

两站共用仓库根目录的依赖。使用 Node.js 22.22.0 或以上版本，本地开发版本为 22.23.1。

### 1. 克隆项目

```bash
git clone https://github.com/ZiYan416/Blog
cd Blog
```

### 2. 安装依赖

推荐使用 `npm` 进行依赖管理：

```bash
npm ci
```

### 3. 配置环境变量

首次配置时，把根目录的 `.env.local.example` 复制为 `.env.local`，填入[对应站点的配置](docs/reader.md#环境变量)。已有配置时保留原文件。

```powershell
pwsh.exe -NoLogo -NoProfile -Command "if (-not (Test-Path -LiteralPath '.env.local')) { Copy-Item -LiteralPath '.env.local.example' -Destination '.env.local' }"
```

文章图片默认保存到 Supabase Storage。若要启用 CloudFlare-ImgBed，请仅在服务端配置可选的
`IMGBED_API_TOKEN`；不要使用 `NEXT_PUBLIC_` 前缀。部署、权限与图片清理策略见
[图片存储与生命周期管理](docs/image-storage.md)。

### 4. 启动开发服务器

```bash
npm run dev
```

在 [localhost:3000](http://localhost:3000) 打开经典版与写作后台。要同时查看新版，在仓库根目录另开终端运行

```bash
npm run reader:dev
```

在 [localhost:4321](http://localhost:4321) 打开阅读站。首次启动会读取已发布文章和配图，至少需要一篇已公开的文章。只预览静态内容时，可以单独运行阅读站。查看栏目样例可先运行 `npm run reader:demo`，再运行 `npm run reader:preview`。正式构建会排除样例。栏目管理和留言簿的启用步骤见[阅读站指南](docs/reader.md#栏目管理与留言簿)。

## 🧭 项目结构 (Architecture)

源码采用“路由编排 + 领域模块 + 共享基础设施”的组织方式：

- `reader/` 存放 Astro 页面、渲染入口、Pages 路由和构建校验。
- `studio-demo/` 提供本地工作台和 MCP 审稿入口，线上管理台在 `src/` 中维护。
- `src/app`：Next.js 路由、页面和 Route Handlers。
- `src/features`：认证、文章、评论、标签、资料、后台等领域代码。
- `src/components`：仅保留跨页面布局和领域无关 UI。
- `src/server` / `src/db`：服务端仓储、缓存与数据库类型边界。

新增或移动代码前，请阅读 [项目结构与模块边界](docs/architecture.md)。

## 🧪 开发检查 (Quality Checks)

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run studio:check
npm run reader:build
npm run reader:verify
npm run reader:nav
npm run reader:check
```

单元测试使用 Vitest，端到端测试使用 Playwright。运行前请按项目环境配置测试所需服务。

## 🤝 参与贡献 (Contributing)

我们非常欢迎且感谢任何形式的贡献！无论是提交 Issue, 增加 Feature 还是改进文档，所有的工作都有助于让项目变得更好。

参与贡献前，请务必阅读我们的 [贡献指南 (CONTRIBUTING.md)](CONTRIBUTING.md) 和 [项目结构规范](docs/architecture.md)。如果你遇到 Bug 或有好的建议，可以参阅对应的模板：

- [报告 Bug](.github/ISSUE_TEMPLATE/bug_report.md)
- [提交需求](.github/ISSUE_TEMPLATE/feature_request.md)

## 📄 开源许可证 (License)

本项目基于 [MIT License](LICENSE) 许可开源。你可以自由地学习、修改和用于任何商业或非商业项目。
