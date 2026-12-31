<h1 align="center">
  <img src="./public/logo.svg" width="80" alt="Logo" /><br/>
  Jay's Blog
</h1>

<div align="center">
  <p>
    <a href="README.md">简体中文</a> | <b>English</b> | <a href="README.ja.md">日本語</a>
  </p>
</div>

<div align="center">
  <h3 align="center">A Modern, Minimalist Digital Garden</h3>
  <p align="center">
    Feel the warmth of life, build a digital garden with code.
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

## 🖥️ Live Preview

**[Suzi Jay Blog](https://blog.suzijay.com/en/)** · [Articles](https://blog.suzijay.com/en/post/) · [Archive](https://blog.suzijay.com/en/archive/) · [Classic](https://classic.suzijay.com/) · [Maintenance](docs/MAINTENANCE.md)

Explore the public home page, reading experience, responsive layout, and light/dark themes. See the [circular theme transition demo and implementation notes (Chinese, with GIF)](https://www.lunalbl.com/post/100022). To try the private editing and administration features, run your own deployment; no public admin account is provided.

## 📖 Introduction

This repository contains the Astro reading site, the Next.js 16 classic site and the writing dashboard. Both sites share posts and comments in Supabase. The owner can publish, revise and archive articles in the dashboard. Archived posts retain their public URLs and discussions.

## ✨ Features

### 🎨 Reading
- Browse in Chinese, English or Japanese. Posts without a translation open in the original Chinese.
- Search by text, year or tag. The static build includes article images, covers, fonts and search indexes.
- Switch paper and dark coffee themes, follow the current section in the desktop outline or open the compact outline on mobile.

### ✍️ Powerful Writing System
- **Dual-Mode Editor**: Built on Tiptap, supporting seamless two-way switching between **WYSIWYG** and **Markdown Source**.
- **Smart Assistance**: Supports automatic image upload on paste, drag-and-drop sorting, and intelligent table of contents generation.
- **Content Monetization**: Integrates author profile settings with tipping QR codes (supports WeChat/Alipay).

### 🛡️ Solid Technical Architecture
- **Full-Stack Type Safety**: TypeScript + Supabase generated types, ensuring end-to-end data safety.
- **Accounts** — The owner manages content. Readers can sign in with GitHub or email to comment.
- **High Performance**: Next.js React Server Components (RSC), server-side Markdown rendering, streamed comments, and on-demand resource loading.
- **[Search and citations](docs/reader.md#搜索与引用)** — Preview the opening paragraph or write a custom description. Publishing updates the sitemap, language links, and structured data. Archived posts keep their original URLs.

## ⚡ Performance

Server-side Markdown rendering, deferred loading, and explicit server/client module boundaries reduce the client-side resource footprint of public pages.

| Metric | Before | After | Change |
| :--- | ---: | ---: | ---: |
| Home page JavaScript (gzip) | 353,499 B | 315,067 B | −10.9% |
| Article page client-referenced assets (raw) | 8,533,843 B | 574,479 B | −93.3% |

These are comparable build baselines recorded on 2026-08-03, not page load times or a measurement of the current release. See the [performance notes](docs/performance.md) for implementation details and regression criteria.

## 🛠️ Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **Language**: TypeScript
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **Components**: [shadcn/ui](https://ui.shadcn.com/)
- **Animations**: [Framer Motion](https://www.framer.com/motion/)
- **Database / Auth**: [Supabase](https://supabase.com/) (PostgreSQL)
- **Editor**: [Tiptap](https://tiptap.dev/)

## 🚀 Quick Start

Requirement: Node.js >= 22.22.0.

### 1. Clone the repository

```bash
git clone https://github.com/ZiYan416/Blog
cd Blog
```

### 2. Install dependencies

It is recommended to use `npm`:

```bash
npm ci
```

### 3. Configure environment variables

Copy `.env.local.example` to `.env.local` and fill in your Supabase configuration:

```bash
test -e .env.local || cp .env.local.example .env.local
```

### 4. Start the development server

```bash
npm run dev
```

Open the classic site at [localhost:3000](http://localhost:3000). In a second terminal, run `npm run reader:dev` for [localhost:4321](http://localhost:4321). The reader requires at least one published post. See the [reader guide](docs/reader.md) for an isolated local workspace and production settings.

## 🧭 Architecture

Routes and request adapters live in `src/app`, domain code in `src/features`, shared layout/UI in `src/components`, and server/database boundaries in `src/server` and `src/db`. Read the [project structure and module boundaries](docs/architecture.md) before adding or moving code.

## 🧪 Quality Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run studio:check
npm run reader:build
npm run reader:verify
npm run reader:check
```

Unit and end-to-end testing use Vitest and Playwright respectively. Configure the required services for the test environment before running the checks.

## 🤝 Contributing

We welcome and appreciate all forms of contributions! Whether it's submitting an Issue, adding a new Feature, or improving the documentation, all efforts help make the project better.

Before contributing, please read the [Contributing Guidelines](CONTRIBUTING.md) and [architecture rules](docs/architecture.md). If you encounter a Bug or have a suggestion, use the corresponding template:

- [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md)
- [Feature Request](.github/ISSUE_TEMPLATE/feature_request.md)

## 📄 License

This project is open-sourced under the [MIT License](LICENSE). You are free to study, modify, and use it for any commercial or non-commercial projects.
