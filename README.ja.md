<h1 align="center">
  <img src="./public/logo.svg" width="80" alt="Logo" /><br/>
  Jay's Blog
</h1>

<div align="center">
  <p>
    <a href="README.md">简体中文</a> | <a href="README.en.md">English</a> | <b>日本語</b>
  </p>
</div>

<div align="center">
  <h3 align="center">A Modern, Minimalist Digital Garden</h3>
  <p align="center">
    生活の温もりを感じ、コードでデジタルの庭を構築しよう。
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

## 🖥️ ライブプレビュー (Live Preview)

**[Suzi Jay ブログ](https://blog.suzijay.com/ja/)** · [記事一覧](https://blog.suzijay.com/ja/post/) · [アーカイブ](https://blog.suzijay.com/ja/archive/) · [クラシック版](https://classic.suzijay.com/) · [運用ガイド](docs/MAINTENANCE.md)

公開サイトではホームページ、記事閲覧、レスポンシブレイアウト、ライト・ダークテーマを体験できます。[円形テーマ切り替えのデモと実装解説（中国語、GIF 付き）](https://www.lunalbl.com/post/100022)もご覧ください。編集・管理機能を試すには、ご自身の環境にデプロイしてください。公開管理者アカウントは提供していません。

## 📖 プロジェクト紹介 (Introduction)

このリポジトリでは、Astro の閲覧サイトと Next.js 16 のクラシック版、執筆用の管理画面をまとめて管理しています。記事とコメントは両サイトで同じ Supabase データベースを使います。管理画面で記事をアーカイブした後も、元の URL とコメントは引き続き公開されます。

## ✨ 主な機能 (Features)

### 🎨 記事の閲覧
- 表示言語は中国語、英語、日本語から選べます。翻訳がない記事には中国語の原文を表示します。
- 本文、年、タグで検索できます。記事の画像や表紙、フォント、検索用のデータもサイトと一緒に配信します。
- 紙色とダークブラウンのテーマを切り替えられます。パソコンでは左側に目次を表示し、スマートフォンでは折りたためます。

### ✍️ 強力な執筆システム
- **デュアルモードエディタ**: Tiptapを基盤とし、**WYSIWYG**（見たままの編集）と **Markdownソース** の双方向の切り替えをサポート。
- **スマートアシスタント**: 画像貼り付けの自動アップロード、ドラッグ＆ドロップによる並べ替え、目次の自動生成が可能。
- **コンテンツの収益化**: クリエイターのプロフィール設定に、投げ銭QRコード（WeChat/Alipay対応）のフローを実装。

### 🛡️ 堅牢な技術アーキテクチャ
- **フルスタックの型安全性**: TypeScript + Supabaseの自動生成型により、フロントエンド・バックエンドのデータ安全性を確保。
- **ログイン**　サイト管理者が記事を管理します。読者は GitHub またはメールアドレスでログインしてコメントできます。
- **高パフォーマンス**: Next.js React Server Components (RSC)、Markdown のサーバー側レンダリング、コメントのストリーミング、必要に応じたリソース読み込み。
- **[検索と引用](docs/reader.md#搜索与引用)**　本文から抽出した概要を確認し、必要に応じて自分で書き換えられます。公開時にサイトマップ、言語別リンク、構造化データを更新します。アーカイブした記事も元の URL で読めます。

## ⚡ パフォーマンス最適化 (Performance)

Markdown のサーバー側レンダリング、遅延読み込み、サーバー・クライアント間の明確なモジュール境界により、公開ページのクライアント側リソースを削減しています。

| 指標 | 最適化前 | 最適化後 | 変化 |
| :--- | ---: | ---: | ---: |
| ホームページの JavaScript（gzip） | 353,499 B | 315,067 B | −10.9% |
| 記事詳細ページのクライアント参照リソース（raw） | 8,533,843 B | 574,479 B | −93.3% |

2026-08-03 に記録された同一条件のビルド基準値です。ページ読み込み時間や現行版の実測値ではありません。実装の詳細と回帰基準は [パフォーマンス文書](docs/performance.md) を参照してください。

## 🛠️ 技術スタック (Tech Stack)

- **フレームワーク**: [Next.js 16](https://nextjs.org/) (App Router)
- **言語**: TypeScript
- **スタイリング**: [Tailwind CSS 4](https://tailwindcss.com/)
- **コンポーネント**: [shadcn/ui](https://ui.shadcn.com/)
- **アニメーション**: [Framer Motion](https://www.framer.com/motion/)
- **データベース / 認証**: [Supabase](https://supabase.com/) (PostgreSQL)
- **エディター**: [Tiptap](https://tiptap.dev/)

## 🚀 クイックスタート (Quick Start)

必要環境：Node.js >= 22.22.0。

### 1. プロジェクトのクローン

```bash
git clone https://github.com/ZiYan416/Blog
cd Blog
```

### 2. 依存関係のインストール

パッケージ管理には `npm` を推奨します：

```bash
npm ci
```

### 3. 環境変数の設定

`.env.local.example` を `.env.local` にコピーし、Supabase の構成情報を入力します：

```bash
test -e .env.local || cp .env.local.example .env.local
```

### 4. 開発サーバーの起動

```bash
npm run dev
```

クラシック版を [localhost:3000](http://localhost:3000) で開きます。別のターミナルで `npm run reader:dev` を実行すると [localhost:4321](http://localhost:4321) で閲覧サイトを確認できます。公開済みの記事が 1 件以上必要です。ローカルでの試用と本番設定は[運用手順](docs/reader.md)をご覧ください。

## 🧭 プロジェクト構成 (Architecture)

ルートとリクエスト境界は `src/app`、ドメインコードは `src/features`、共有レイアウト/UI は `src/components`、サーバーとデータベースの境界は `src/server` と `src/db` に配置します。コードを追加・移動する前に [プロジェクト構成とモジュール境界](docs/architecture.md) を参照してください。

## 🧪 開発時のチェック (Quality Checks)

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

ユニットテストには Vitest、E2E テストには Playwright を使用します。実行前にテスト環境で必要なサービスを設定してください。

## 🤝 貢献について (Contributing)

どのような形での貢献も大歓迎です！Issueの報告、新機能の追加、ドキュメントの改善など、すべての作業がプロジェクトを良くすることに繋がります。

貢献する前に、[貢献ガイド](CONTRIBUTING.md) と [アーキテクチャ規約](docs/architecture.md) を確認してください。バグ報告や提案には対応するテンプレートを使用してください：

- [バグ報告 (Bug Report)](.github/ISSUE_TEMPLATE/bug_report.md)
- [機能リクエスト (Feature Request)](.github/ISSUE_TEMPLATE/feature_request.md)

## 📄 ライセンス (License)

本プロジェクトは [MIT License](LICENSE) の下でオープンソース化されています。商業・非商業を問わず、学習、変更、使用することが自由に許可されています。
