# 开源项目维护手册

本手册记录本仓库的**项目特定**维护约定；通用行为准则、Issue/PR 默认模板和安全报告指引可由账号级公开 `.github` 仓库统一提供。仓库已有的 Issue/PR 模板优先级高于账号默认模板，不应为统一而覆盖。

## 日常维护

阅读站、经典版和写作后台都在 [ZiYan416/Blog](https://github.com/ZiYan416/Blog) 维护。两个部署使用同一条 `master` 分支，内容共用一个 Supabase 项目。

| 要做的事 | 入口 |
| --- | --- |
| 写作、发布、整理栏目、审核留言、查看统计 | [管理台](https://blog.suzijay.com/dashboard)。日常更新不触发部署。发布后刷新阅读页核对，通常在 30 秒内更新。 |
| 归档或恢复 | [文章列表](https://blog.suzijay.com/dashboard/posts)。[历史归档](https://blog.suzijay.com/archive/) 保留原链接，单篇操作可撤销。停止公开须单独撤下。 |
| 修改阅读模板、公开接口或搜索 | `reader/` 和 `src/server/publication/`，见[构建与检查](reader.md#本地运行) |
| 修改经典版、管理台、登录或评论接口 | `src/`，见[模块边界](architecture.md) |
| 修改表结构、数据库函数或权限 | `supabase/migrations/` 和数据库测试。先验证隔离库和备份恢复，再按迁移版本升级。 |
| 本地试写和 MCP 审稿 | [本地工作台](reader.md#本地工作台) 和 [MCP 指南](ai-publishing.md)。本机数据和服务不随仓库发布。 |

## 分支及合并

- `master`：发布/稳定分支；`develop`：日常集成分支。
- 常规功能及缺陷修复从最新 `develop` 派生短期分支，PR 默认指向 `develop`。
- 稳定版本由维护者审查后通过 PR 从 `develop` 合并到 `master`。紧急修复先评估影响，修复后同步回 `develop`。
- 禁止未经审查直接合并依赖升级、数据库迁移或涉及鉴权的变更。不要自动批量合并 PR。
- 临时分支在 PR 合并、确认不再需要后再删除；长期分支、既有工作分支不作批量清理。

## Issue 与 PR

1. 先搜索现有 Issue/PR，避免重复。Bug 说明复现步骤、预期/实际结果、环境和脱敏证据。
2. 大型功能建议先讨论范围、兼容性及验收标准；安全漏洞不要在公开 Issue 中披露细节。
3. PR 说明变更目的、影响范围、相关 Issue、测试结果、风险及回滚方式；有界面改动时提供合适的截图或动图。
4. 至少完成作者自检、适用的自动化检查和维护者审查后再合并。CI 通过是必要信号，不等于自动批准变更。

## 本仓库验证矩阵

GitHub Actions 的 `.github/workflows/ci.yml` 当前针对 PR 和推送到 `master` / `develop` 执行：

| 检查 | 命令或机制 |
| --- | --- |
| 代码规范 | `npm run lint` |
| 类型检查 | `npm run typecheck` |
| 单元测试 | `npm test` |
| 经典版与后台构建 | `npm run build` |
| 阅读站与本地工作台 | `npm run studio:check`、`npm run reader:build`、`npm run reader:verify`、`npm run reader:check` |
| 浏览器回归 | `npm run reader:nav`、`npm run test:e2e`（Playwright） |
| 数据库验证 | `supabase start`、`supabase test db` |

开发者至少完成与变更相关的检查；涉及数据库、路由、部署或安全的修改应执行对应专项验证。记录未运行的步骤，不将未经运行的测试写为“已通过”。

## 依赖与安全

- 依赖升级一次聚焦少量直接关联的软件包；重大版本升级单独评估兼容性、构建、数据库迁移及回滚。
- `package-lock.json` 与 `package.json` 保持一致；不要提交密钥、真实用户数据或本地环境文件。
- 发现安全漏洞时优先使用仓库的私密漏洞报告入口（如已启用）；不可用时先通过维护者公开的私密联系渠道沟通，勿在公开 Issue 中贴出利用细节。
- 启用 Dependabot、安全告警、自动合并及分支 Rulesets 属于仓库 Settings 管理任务；不因存在本手册就视为已开启。

## 发布和回滚

1. 确认目标提交、CI、待解决的阻断问题及必要的数据备份/迁移说明。
2. 更新版本说明和 README，确认发布后将 `develop` 合并到 `master`。分别检查 Cloudflare Pages 阅读站和 Vercel 经典版的部署提交、状态及[线上验收项](reader.md#上线验收)。
3. 生产部署出现回归时优先撤销对应部署或回滚到最近的已验证版本；数据库迁移须单独核查可逆性。
4. 保留版本、测试证据与事故复盘链接，避免仅通过删除分支处理故障。

## 与通用维护中心的关系

账号级 `ZiYan416/.github` 适合放**默认**社区健康文件及可复用工作流。本仓库特有的技术验证、数据库操作和分支策略继续由本手册、`CONTRIBUTING.md` 和当前 CI 定义。未来接入可复用工作流时，先经 PR 对照验证，不直接替换已有 CI。
