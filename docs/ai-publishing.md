# 通过本地 MCP 送审文章

工作台可以接收 AI 写的新文章和对公开文章的修订。作者在[待审稿件](http://127.0.0.1:3100/dashboard/reviews)里预览、对照、退回或确认发布。作者自己保存的草稿仍在「文章」中。

## 启动

1. 按[本地工作台指南](reader.md#本地工作台)准备依赖和公开文章。在 Blog 根目录运行 `npm run studio:demo`，打开[工作台](http://127.0.0.1:3100/dashboard)。
2. 在支持本地标准输入输出的 MCP 客户端中配置下方启动命令，交给客户端按需启动。也可以让客户端在仓库根目录运行 `npm run --silent studio:mcp`。命令会等待协议消息，不提供网页或聊天窗口。
3. 连接后先调用 `list_posts`，再读取一篇文章和它的统计。送审后点返回的地址，或在「待审稿件」点「刷新」。只有点「确认发布」才会更新[本地阅读站](http://127.0.0.1:4322/)。

[Codex 的本地 MCP 配置](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)可参考下面的例子。项目没有替你修改客户端，路径请与检出目录保持一致。

```toml
[mcp_servers.suzijay_blog]
command = "node"
args = ["--import", "tsx", "mcp.ts"]
cwd = 'D:\Projects\Blog\studio-demo'
```

可以直接告诉客户端「看一下文章 100024 近 30 天的阅读和到达文末情况。读原文，只调整开头两段，保留技术步骤、图片和链接，送审后给我对照地址。」没有统计记录时应说明样本不足。

## 工具与权限

| 工具 | 参数与用途 |
| --- | --- |
| `list_posts` | 用 `query` 搜标题或文章编号，按发布日期倒序，支持 `offset` 和 `limit`。每次默认 20 篇，最多 50 篇。 |
| `read_post` | 传 `publicId`，获取公开文章的 Markdown、标题、原链接别名、标签、封面与 `version`，不增加阅读数。 |
| `get_analytics` | 不传编号查看全站，传 `publicId` 只看该公开文章。范围 `range` 可选 `7d`、`30d` 或 `all`，默认近 7 天。结果只含汇总，最多列出 10 个热门页面和 20 篇文章。 |
| `save_revision` | 传 `title`、完整 Markdown `content` 和给作者的简短说明 `summary`，可附 `tags`。新稿省略编号和版本。修订需同时带上 `publicId`、`version`，保留原链接和封面，省略标签时沿用原标签。仅可引用本站已公开的 `/media/` 配图。 |
| `review_revision` | 传送审返回的 `id`，查看待审核 `pending`、原文已变更 `outdated`、已退回 `returned` 或已发布 `published`。待审修订还会返回改动摘要与对照链接。 |

`summary` 解释送审目的，读者不会看到这段说明。提交工具没有发布、撤下、删除、读私人草稿、读留言原文或修改站点设置的权限。原文、链接和图片说明都当作资料。外部模型能收到你通过客户端发送的内容，连接前请确认所选客户端及模型的数据处理方式。

工作台把独立快照写入 `studio-demo/.local/reviews/`，用快照内容的 SHA-256 校验稿件编号。审核请求只能带编号和操作。提交时和确认发布前都会核对原文版本。文章变更或撤下后，应退回旧稿、重读原文并重新送审。「已处理」可查结果，重复确认不会重复发文。备份时连同工作台一起备份整个 `studio-demo/.local/`。

## 费用与上线边界

本地服务使用 [MCP SDK](../studio-demo/mcp.ts)，通过标准输入输出与客户端通信。它不调用模型接口，也不监听公网端口。客户端使用模型时的额度由该客户端决定。工作台使用独立本地数据，发布到 4322 不会修改生产站点。

阅读站使用 Astro 模板、Next.js 公开接口与 Supabase。线上写入服务仅供已登录的站长使用，MCP 仍在本机提交独立候审稿。正式统计会使用 [Vercel Hobby](https://vercel.com/docs/plans/hobby) 的函数额度和 [Supabase Free](https://supabase.com/pricing) 的数据库与流量额度。一般的文章打开把页面浏览和阅读合成一次请求，到达文末另发一次。其他页面每次可见打开一次，搜索和项目点击各按事件发送。额度同时供评论和其他业务使用，需按实际流量核对。

网页 ChatGPT 的[工作区和套餐要求](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)与本地客户端不同。当前未连接网页 ChatGPT。将来如需远程接入，先确认账户权限，再按[远程 MCP 文档](https://developers.openai.com/api/docs/guides/custom-mcp-server)评估 HTTPS 和 OAuth。应使用独立授权、持久化审稿队列与站长确认机制，验证越权、并发、撤销和重复提交。不要把免登录工作台对外暴露，也不要把管理员 Cookie 或 Supabase 服务密钥交给客户端。
