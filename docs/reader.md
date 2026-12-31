# Suzi Jay 阅读站

正式环境的两个站点共用一份内容。作者在 Next.js 管理台写作，读者在新版阅读。经典版保留原有首页、文章页和评论，后续发文无需维护两份稿件。

| 站点 | 本地地址 | 正式域名 | 职责 |
| --- | --- | --- | --- |
| Astro 阅读站 | [localhost:4321](http://localhost:4321) | `blog.suzijay.com` | 文章、标签、搜索、字体和正文配图 |
| Next.js 管理台 | [localhost:3000/dashboard](http://localhost:3000/dashboard) | [blog.suzijay.com/dashboard](https://blog.suzijay.com/dashboard) | 站长登录、写作、发布和站点管理 |
| Next.js 经典版 | [localhost:3000](http://localhost:3000) | `classic.suzijay.com` | 原版前台、读者登录、评论、分享、赞赏和计数 |

`suzijay.com` 和 `www.suzijay.com` 留给 Lunar。图床入口和文章图片存储单独配置。

## 站长登录

从阅读站页脚的钢笔图标进入[管理台](https://blog.suzijay.com/dashboard)。第一次进入新域名需要用已有站长账号登录。打开文章修改、栏目管理或统计的链接时，登录后回到原页面。留言账号没有管理权限，可以点「切换账号」。经典版的读者登录与站长登录各用自己的浏览器会话。经典版和旧域名上的后台书签会跳到新版对应页面，保留栏目、文章编号和筛选参数。经典版正文和读者资料地址不变。

正式环境由 [Pages 路由](../reader/public/_routes.json) 将后台、登录、管理接口和所需资源交给 [Pages Worker](../reader/public/_worker.js)。它只在配置的阅读站源地址上转发给 Vercel，保留浏览器的原始来源。仅在 Pages 构建命令设置的环境变量不会自动传入函数，`reader:verify` 会验证没有运行时变量的正式域名和预览地址。Next.js 和 Supabase 仍检查登录状态与管理权限。首页、文章、搜索和图片由 Pages 静态提供。单独运行 Astro 预览不会执行 Worker，本地请用表中的 Next.js 地址访问管理台。

## 归档和恢复

在 [管理台文章列表](https://blog.suzijay.com/dashboard/posts) 点文章右侧的归档图标，或点击「批量归档」后勾选文章，核对数量后确认。切换筛选或搜索时会清空勾选，单次最多 100 篇。进入「历史归档」可以单篇或批量恢复。选中文章的状态发生变化时，整批操作取消。

[历史归档](https://blog.suzijay.com/archive/) 按原发布日期列文。归档后，原编号、别名、图片、已公开译文、评论、阅读数和修订都保留。两个站点的常规列表、标签、站内搜索和首页不展示归档文章。读者和搜索引擎仍能通过公开地址访问。要停止公开，请在编辑器单独确认「撤下」，并检查阅读站的重建结果。

旧库按时间顺序应用迁移。[公开归档迁移](../supabase/migrations/20261230000002_post_archives.sql) 不会自动归档已有文章。归档与恢复沿用发布时的重建钩子，在阅读站下一次部署完成后生效。

[文章时间戳迁移](../supabase/migrations/20261230000003_retire_duplicate_post_timestamp.sql) 仅在旧库中存在重复的全字段更新时间触发器时停用它，保留编辑时更新时间的触发器。阅读计数不再影响审稿版本和最近修改时间。迁移不回写历史时间戳。

## 页面与插画

文章页在 1080px 及以上使用左侧常驻目录和右侧正文。滚动时标出当前章节并展开所属小节，点击目录箭头可查看其他章节的小节。小屏幕使用折叠目录，打开后可以浏览完整层级。没有章节标题时正文居中。

文章标题按可用宽度换行。信息行右端显示管理台设置的封面，点击可放大。构建时将封面按原比例生成同源 WebP 缩略图和大图，三种语言共用。阅读时只加载缩略图，大图也用于链接分享预览。未设置封面时不显示图片，分享预览沿用默认月面图。

正文中每段首次出现的站外文字链接会显示网站图标。图标按主机名从 [reader/link-icons](../reader/link-icons) 读取，例如 `github.com.png`。微软、知乎和华硕的部分跳转域名沿用所属网站的图标。新域名优先使用构建缓存，缺失时只将公开主机名交给 Google S2 获取图标。失败时保留文字链接。若构建网络无法访问该服务，可将对应的 32 × 32 PNG 放在同一目录。阅读时所有图标与页面同源。

正文里的站外 HTTP(S) 链接在正常点击、中键或键盘激活时显示目标域名。读者确认后在新标签页打开，也可以取消或按 Esc 留在原处。无 JavaScript 时显示静态提醒，保留原链接。提醒显示的是链接的初始域名，无法验证后续跳转目标。

顶部导航为「文章、碎片、相册、友人、留言簿、更多」。标签从文章归档进入。「更多」中，手写签名指向主站 `suzijay.com`，图床默认指向 `NEXT_PUBLIC_IMGBED_ORIGIN`，状态监控默认指向 `status.lunalbl.com`。管理员可以在「站点设置」里修改这三个项目链接。图床域名迁移和图片上传配置独立维护。碎片、相册和友人共用一份内容，在三种语言的页面按相同顺序显示。留言簿是独立的全站讨论区。

首页只列最近 5 篇公开文章。读者可以通过 [文章归档](http://localhost:4321/post/) 按年份浏览全部文章，通过 [标签](http://localhost:4321/tag/) 进入分类，或按 Ctrl / ⌘ + K 打开 [搜索](http://localhost:4321/search/)。首次输入关键词时才下载全文索引。命中正文时显示相关段落并高亮关键词。搜索和年份可以组合，刷新或切换语言会保留这两个条件。404 页提供回到首页、查看归档和搜索的入口。页脚的「经典版」在文章页保留相同的文章编号。

自述取材自经典版关于页。首页插画 [moonwatcher.webp](../reader/public/moonwatcher.webp) 用内置 imagegen 生成，保存为带透明通道的 600 × 600 WebP。明暗主题共用同一个文件。页脚小景在 [Moon.astro](../reader/src/components/Moon.astro) 中绘制。

<details>
<summary>插画生成提示词</summary>

Original spot illustration for the quiet personal notebook of a programmer who loves the moon. One delicate, slightly whimsical old-fashioned pen-and-ink vignette, a little like a beautiful 1930s bookplate. True transparent background, square canvas. A small, very dark ink black cat seen from behind, expressive pointy ears, long tail curling down in a loose question mark over the right edge, sits on two horizontally stacked, slightly crooked closed old books. It is looking up towards the upper left at a small warm golden ochre crescent moon, six delicate scattered stars and tiny ink dots. A very small elegant, brass astronomical telescope on a fine wooden tripod to the cat's left, leaning up towards the moon, legs resting next to books. Keep the cat and the telescope simple and absolutely legible at a very small size. The whole composition sits on a few gestural pen strokes of ground. Engraver’s black ink outlines with a handmade touch, fine directional irregular hatching, restrained ivory fills inside the shapes of the books, just a tiny bit of muted ochre in the moon and telescope, vintage Japanese editorial illustration, spare and poetic. Distinctive slender silhouettes and a graceful composition balanced across the canvas, minimal, asymmetrical, airy. Fill the square generously with the illustration with only 6% breathing room, nothing cropped. No text, no letters, no numbers, no human, no border or frame, no badge, absolutely no sky, NO large shaded background, NO gradient, no paper rectangle or white halo or sticker outline. The sky and the area BETWEEN objects must be clear transparent alpha, so this can be laid directly on a web page.

</details>

## 本地工作台

[工作台](http://127.0.0.1:3100/dashboard) 和 [阅读站](http://127.0.0.1:4322/) 使用独立数据，只监听本机回环地址。界面沿用正式版，不需要登录。请按地址区分环境。普通的 `localhost:3000/dashboard` 会读取 Next.js 配置，可能直接连接线上内容库。

1. 在 Blog 根目录用 Node.js 22.23.1 运行 `npm ci`。已有依赖时跳过。首次运行 `npm run reader:demo`，使用匿名权限准备公开文章和素材。已有 `reader/.cache/studio-seed.json` 和对应素材时可跳过。
2. 在根目录运行 `npm run studio:demo`。打开上面的两个地址。宽屏可收起左栏，手机从左上角打开导航。首次进入某些页面需要编译。
3. 使用完毕后在启动窗口按 Ctrl+C。下次运行同一命令即可继续。备份时先停止服务，再复制整个 `studio-demo/.local/` 目录。日常修改和配图保存在这里，重新构建阅读站不会覆盖。

| 维护内容 | 操作 |
| --- | --- |
| 文章 | 点「写文章」，编辑富文本或 Markdown，支持直接粘贴图片。展开「发布设置」管理封面和标签。点「发布」进入预览，确认后阅读站才会更新。 |
| 已发布文章 | 「存草稿」只保存修订。再次打开后点「恢复内容」继续写。点「更新发布」对照原文，可以返回编辑。若另一窗口已发布，请先保留手里的修改，并重新打开最新版本核对。「撤下」单独确认，当前内容转为草稿。 |
| 历史归档 | 在文章列表选择公开文章并确认归档。已归档文章可在「历史归档」筛选中恢复。[详细说明](#归档和恢复) |
| 碎片、相册、友人 | 分别从时间线、照片网格和站点名录进入编辑，支持草稿、更新和撤下。手机上先选条目再编辑。初始摘录和照片保留来源，不会带入正式构建。 |
| 留言与评论 | 在阅读站文章末尾或留言簿发送，回工作台审核。友链申请可单独筛选，通过后仍需手动录入「友人」。 |
| 待审稿件 | 在[送审指南](ai-publishing.md)中查看本地 MCP 的接入方法。独立审核新文和修订，确认后才会发布。 |
| 访问统计 | 查看新版全站或单篇的浏览、阅读、文末到达与互动。详见[统计口径](#阅读统计)。 |
| 站点设置 | 切换中文、英文和日文，编辑问候、短句和自述。缺少译文的字段沿用中文。下方可修改三个项目链接。图床链接与图片存储配置独立。 |

这里不导入私密草稿、线上账号或历史留言，不调用翻译、远端图床上传或部署钩子。修改只会在本地发布到 4322 端口，刷新阅读页即可查看。请用上传或粘贴引入本地图片。

### 隔离验收

先运行 `npm run studio:check`。浏览器验收使用 `npm run studio:demo -- --verify`，它会先构建后台，再在 3110 和 4332 端口启动独立实例。等两个站点都就绪后，另开终端运行 `npm run studio:smoke`。该模式关闭后台热更新，改代码后需要重新启动验收服务。测试只改动 `studio-demo/.local/verify/` 和 `reader/.cache/studio-verify/` 下的业务数据，输入内容前会检查隔离标记。浏览器用例还会启动独立 MCP 客户端，核对匿名统计、稿件预览和确认发布。

## 本地运行

在仓库根目录使用 Node.js 22.23.1 和 npm。首次检出运行 `npm ci`。已有可用依赖时可直接启动。按根目录的 `.env.local.example` 准备 `.env.local`，保留已有配置。

1. 运行 `npm run dev`，在 3000 端口启动经典版。
2. 另开终端运行 `npm run reader:dev`，在 4321 端口打开阅读站。两边统一使用 `localhost`，端口变化时同步调整下表中的地址。
3. 只看静态内容时可以单独启动阅读站。它在启动时读取公开数据，数据库内容变化后重新运行 `npm run reader:dev`。开发时不要同时启动另一个阅读站构建任务，以免覆盖同一份生成文件。

只想查看四个栏目的版式时，在根目录运行 `npm run reader:demo`，然后运行 `npm run reader:preview`。样例取自已公开文章的摘录、封面和自有站点，每页标明来源。留言和友链申请只能在本页预览，不写入数据库，也不会向经典版发送内容。两站的地址都必须指向本机，并关闭 `READER_RECORD_VIEWS` 和 `READER_SECTIONS_ENABLED`。演示文件单独生成在 `reader/.cache/demo/`。

检查普通构建时，停止阅读站开发服务器，然后在根目录运行

```bash
npm run reader:build
npm run reader:check
npm run reader:verify
npm run reader:preview
```

普通构建使用 `reader/dist/`，不包含上述样例。`reader:verify` 和 `reader:preview` 根据最近一次准备的数据选择目录，切换构建后请重启预览服务。

两个本地预览都启动后，另开终端运行 `npm run reader:smoke`。它用 Playwright 在桌面和手机宽度检查公开文章、搜索、弹窗及同篇互跳，并将截图放到 `reader/.cache/preview/`。脚本只用于本站的公开文章样例，拦截浏览器写请求，不会完成真实登录和留言。

`reader:build` 和 `reader:dev` 均先运行 `reader:prepare`，会访问 Supabase、正文图片和封面的来源。首次单独运行 `reader:check` 前也要准备数据。`reader:preview` 只提供已生成的静态文件。若要使用本地生产模式的经典版，先配置 `NEXT_PUBLIC_READER_URL=http://localhost:4321`，再运行 `npm run build` 和 `npm run start`。

新封面可上传到自有图床或 Supabase 公开文章存储。部分旧文的站外封面沿用[已核对的来源和路径](../reader/src/lib/images.ts)。无法获取的封面会在构建日志中标出文章编号，正文仍可发布。更换封面时使用新的文件地址，以免复用旧缓存。

## 阅读统计

打开[全站统计](http://127.0.0.1:3100/dashboard/stats)，选择近 7 天、近 30 天或全部时间。点击顶部指标切换趋势。用标题或编号搜索文章，点文章名看单篇。文章管理列表里的阅读和评论数也能进入[单篇明细](http://127.0.0.1:3100/dashboard/stats?post=100024)。统计按北京时间汇总，今天的数据会随访问更新。重新打开统计页查看最新结果。

| 指标 | 口径 |
| --- | --- |
| 页面浏览 | 新版阅读站的可见页面每次打开记一次，包含首页、文章、归档、标签、栏目、搜索和 404。语言版本归并到同一路径，另计界面语言。后台和经典版不进入新版趋势。 |
| 文章阅读 | 文章连续可见 1 秒后计数。同一标签页用会话存储按文章编号去重，切换语言和刷新不重复计入。快速离开只记页面浏览。浏览器禁用会话存储时只计浏览。 |
| 到达文末 | 文章获得一次阅读后，正文末端进入可视区记一次。比例为到达次数除以阅读次数。允许次日归入原阅读日，不能据此判断读者是否逐字读完。 |
| 来源和设备 | 从浏览器来源归类为站内、搜索引擎、GitHub、社交平台、其他外站或直接与未知。按窗口宽度和触控能力估计手机、平板和电脑。 |
| 搜索、404、项目 | 只记录搜索和无结果次数、固定的 404 页面以及主站、图床和状态监控的点击次数。 |
| 评论 | 只计当前审核通过的评论与回复，按提交日期统计。全站含留言簿，单篇只含该文章的公开评论。 |
| 累计阅读 | 在线沿用文章原有累计值，含经典版阅读。本地沿用 `visits.json` 旧计数，新数据存入 `studio-demo/.local/reader-daily.json`。不会把旧累计值摊入每日趋势。 |

站点只保存按日期和页面合并的计数。浏览统计请求不带登录 Cookie 或来源网址，统计库不保存 IP、账号、访客标识、搜索词或错误访问的原路径。留言身份与浏览分析分开。访客禁用脚本、网络失败或请求被阻止时会有漏计，数据不代表独立访客数。阅读端只在文章标题下显示这篇文章的累计阅读数，接口不可用时隐藏。

### 正式环境的启用步骤

1. 在隔离数据库先应用[阅读统计迁移](../supabase/migrations/20261230000001_reader_activity.sql)，运行[权限与计数用例](../supabase/tests/reader_activity.test.sql)。正式管理台的统计页依赖 `reader_daily`。新库可用完整的 [schema.sql](../supabase/schema.sql)。
2. 在 Next.js 配置 `NEXT_PUBLIC_READER_URL` 与服务端专用的 `SUPABASE_SERVICE_ROLE_KEY`。在 Astro 配置 `READER_SITE_ORIGIN` 和 `READER_CLASSIC_ORIGIN`。两边的阅读站地址要完全一致。
3. 准备好写入时，在 Next.js 服务和 Astro 构建环境分别设置 `READER_RECORD_VIEWS=true`，重新部署两站。默认关闭时，新版阅读站不会发统计请求，Next.js 的计数接口也不写入。停用时关闭两边的开关并重建，旧数据会保留。
4. 打开测试文章，切换语言并刷新，核对 3 次浏览、1 次阅读。滚动到文末后核对 1 次到达。核对经典版的阅读只增加文章累计值。使用真实库构建本地预览时保持计数关闭。

## 栏目管理与留言簿

在隔离项目里先应用原有数据库结构，依次应用 [栏目迁移](../supabase/migrations/20261229000002_reader_sections.sql)、[站点设置迁移](../supabase/migrations/20261229000003_reader_settings.sql) 和 [文章版本校验迁移](../supabase/migrations/20261230000000_reviewed_posts.sql)。正式版编辑器更新文章依赖 `update_reviewed_post`，先应用迁移并跑通[并发发布用例](../supabase/tests/reviewed_posts.test.sql)，再部署新后台。新建库也可以使用已包含这三项迁移的 [schema.sql](../supabase/schema.sql)。[数据库用例](../supabase/tests/reader_sections.test.sql) 检查管理员权限、访客审核、文章与留言的回复边界和撤下行为。[站点设置用例](../supabase/tests/reader_settings.test.sql) 检查首页草稿隔离与发布权限。启用前保持两站的 `READER_SECTIONS_ENABLED=false`，普通构建会显示空栏目和其他阅读入口，旧库仍可使用文章评论。

两站指向同一测试库，在 Next.js 服务端和 Astro 构建环境分别设置 `READER_SECTIONS_ENABLED=true`。开发时重启两个开发服务器，生产模式需要重新构建两站并重启经典版。确认 `NEXT_PUBLIC_READER_URL` 等于 `READER_SITE_ORIGIN`，`READER_CLASSIC_ORIGIN` 指向运行中的 Next.js。登录弹窗、跨站消息和读取留言都依赖这两个源地址。使用真实账号验收时，沿用经典版的 Supabase 邮箱与 GitHub 登录配置。

- 正式管理台使用 `/dashboard`。文章与修订在 `/dashboard/posts`，设置在 `/dashboard/settings`，留言审核在 `/dashboard/comments`，统计在 `/dashboard/stats`。站长可以从顶栏退出。经典版读者资料仍在 `/profile`，本地送审队列独立运行。更新已发布文章的修订使用已有的 `post_autosaves` 表。未配置表或权限异常时，应先修复保存错误，避免丢失修改。
- 管理员从控制台进入 [栏目管理](http://localhost:3000/admin/sections)。碎片可以配 9 张图，每组相册最多 60 张，可粘贴或上传图片、调整顺序、填写图注。图片仍存放在现有公开图床或 Supabase 的公开存储中。即使栏目尚在草稿，取得原始图片地址的人也可能看到图片。
- 存草稿只更新编辑副本。发布时写入公开副本，撤下时保留草稿。两个窗口同时编辑时，后保存的一方会收到版本冲突提示。发布和撤下会请求阅读站构建，未配置钩子时手动执行 `npm run reader:build` 和 `npm run reader:verify`。读者会在构建部署完成后看到改动。
- 友人名录收录 HTTPS 站点。读者可从友人页进入 [友链申请](http://localhost:4321/guestbook/?intent=friend)，填写站名、地址和简介。提交后在 [留言与评论](http://localhost:3000/dashboard/comments) 选择「留言簿和友链申请」审核。批准会公开这条留言。需要收录时，管理员另在栏目管理的「友人」中添加并发布。
- 留言和回复无需重建阅读站。读者填好内容后，用经典版会话登录并确认发送。访客留言在审核后显示，管理员留言直接公开。公开接口仅返回已审核内容、显示名、时间、留言编号和回复树。读取失败时可以重试，静态页面照常可读。
- 上线前分别核对本机样例、未启用时的空状态和隔离库中的发布内容。正式构建只发布 `reader/dist/`。若需停用，关闭两站的栏目开关并重新构建，保留数据库里的记录。

## 环境变量

本地准备脚本只从根目录 `.env.local` 选取阅读站所需的变量，进程环境优先。托管时分别配置两个项目。源地址只填协议、主机和必要的端口，正式环境使用 HTTPS。更换地址后重新构建对应站点。

| 变量 | 使用方 | 本地 | 正式环境 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY` | 两站 | 填项目地址和公开匿名密钥 | 两站指向同一内容库 |
| `NEXT_PUBLIC_SITE_URL` | Next.js | `http://localhost:3000` | 未指定 `READER_CLASSIC_ORIGIN` 时沿用原站地址 |
| `NEXT_PUBLIC_READER_URL` | Next.js | 开发模式默认 `http://localhost:4321` | 新版就绪后填 `https://blog.suzijay.com` |
| `READER_SITE_ORIGIN` | Astro 构建 | 默认 `http://localhost:4321` | `https://blog.suzijay.com` |
| `READER_CLASSIC_ORIGIN` | Next.js 服务端和 Astro 构建 | 阅读站默认 `http://localhost:3000` | 两站均填 `https://classic.suzijay.com`，用于经典版元数据、站点地图和互动入口 |
| `READER_RECORD_VIEWS` | Next.js 服务端和 Astro 构建 | 默认 `false` | 统计迁移完成后按需在两边设为 `true` |
| `READER_SECTIONS_ENABLED` | Next.js 服务端和 Astro 构建 | 默认 `false` | 栏目和站点设置两项迁移完成后，两边同步设为 `true` |
| `READER_TRANSLATIONS_ENABLED` | Next.js 服务端和 Astro 构建 | 默认 `false` | 译文迁移完成后两边同步设为 `true` |
| `NEXT_PUBLIC_IMGBED_ORIGIN` | 两站 | 留空沿用旧图床 | [验证同路径取图](image-storage.md#图床域名切换)后两站设为 `https://img.suzijay.com` |
| `SUPABASE_SERVICE_ROLE_KEY` | 仅 Next.js 服务端 | 启用正式统计时需要 | 只交给 Next.js 服务端，禁止在阅读站配置 |
| `IMGBED_API_TOKEN` | 仅 Next.js 服务端 | 可选，留空时使用 Supabase Storage 上传 | 使用外部图床时配置 |
| `READER_DEPLOY_HOOK_URL` | 仅 Next.js 服务端 | 留空 | 只在正式环境配置阅读站的部署钩子 |
| `READER_DEPLOY_ON_BUILD` | Vercel 生产构建 | 默认 `false` | Pages 收不到 Git 推送时设为 `true`，复用上面的部署钩子 |

阅读站仅在构建端使用 Supabase 的公开匿名配置。不要把服务角色密钥、图床令牌、部署钩子或整份 `.env.local` 放进阅读站项目或静态产物。用真实内容本地预览时，保持计数关闭。经典版的写入和计数仍连接其配置的数据库，发布、评论和删除测试请使用隔离环境。

## 多语言与自动翻译

简体中文保留原路径，英语和日语分别加 `/en` 和 `/ja`。可在本地预览 [中文](http://localhost:4321/post/100024)、[英文界面](http://localhost:4321/en/post/100024) 和 [日文界面](http://localhost:4321/ja/post/100024)。语言菜单切换同一篇文章。三种语言沿用同一文章编号、评论和阅读计数，经典版及其嵌入式互动窗口仍使用中文。

三语界面始终可用。未启用译文存储或某篇没有当前版本的译文时，列表和阅读页标明中文原文。对应外语页面以中文页为规范地址，不进入站点地图。每种语言单独生成静态搜索索引，覆盖对应译文和缺失译文的中文内容。阅读和静态站构建均不请求翻译服务。

1. 先在隔离 Supabase 项目依次执行[译文迁移](../supabase/migrations/20261229000000_post_translations.sql)和[机译来源迁移](../supabase/migrations/20261229000001_machine_translations.sql)。新建数据库也可以使用已合并该迁移的 [schema.sql](../supabase/schema.sql)。在具备 pgTAP 的测试库运行[权限与版本测试](../supabase/tests/translations.test.sql)及[自动发布测试](../supabase/tests/machine-translations.test.sql)。切勿将测试脚本指向生产环境。
2. 将两站的连接配置指向同一个隔离项目，设置 `READER_TRANSLATIONS_ENABLED=true` 后重启后台并重新构建阅读站。开关关闭时旧数据库无需提供任何新增列。开启后若译文查询失败，构建会中止，以免误删现有发布版。
3. 管理员先保存中文原稿，在文章编辑页打开「管理译文」。分别输入或粘贴英文、日文的标题、摘要和 Markdown，保存各自草稿。对照原文审核并确认发布。保存新草稿不会改动已发布的译文，撤回译文后草稿仍保留。
4. 原文标题、摘要或正文变化后，旧人工译文在下次构建时回退到中文，作者重新对照原文保存、审核后方可恢复。仅增加阅读量不会改变原文版本。发布或撤回后检查构建状态，未配置部署钩子时在根目录运行 `npm run reader:build` 和 `npm run reader:verify`。线上静态页面在新产物部署成功前仍保留上一次版本。

### 可选的微软机器翻译

[Azure Translator 标准文本翻译 F0](https://azure.microsoft.com/zh-cn/pricing/details/translator/)每月免费 200 万字符，[每个目标语言单独计量](https://learn.microsoft.com/azure/ai-services/translator/service-limits)。先在 Azure 确认使用单服务免费层 F0。应用无法从密钥识别计费层级，填写付费资源的密钥可能产生费用。不要将 Azure 密钥写入公开变量或 Astro 构建环境。

- 仅在 Next.js 后台设置 `AZURE_TRANSLATOR_KEY` 和 `AZURE_TRANSLATOR_F0_ENABLED=true`，区域资源另填 `AZURE_TRANSLATOR_REGION`。使用全球标准文本翻译端点。[资源和凭据说明](https://learn.microsoft.com/zh-cn/azure/ai-services/translator/how-to/create-translator-resource)。重启服务或重新部署后生效。未开启、没有密钥或关闭译文管理时，自动翻译不运行。
- 中文文章首次发布，或已公开文章的标题、摘要、正文发生变化时，后台先提交原文。响应后自动读取公开版本，发送标题、摘要和 Markdown 中的可译文字到微软，跳过代码块、行内代码、图片及链接目标。[微软文本翻译数据说明](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/translator/data-privacy-security)。保存草稿、改标签、加精选和读者切换语言不会触发翻译。
- 英日译文分别自动发布。写入前重新检查管理员权限、发布状态、原文版本和已有译文。机译成功后再请求一次阅读站重建。只有机器翻译的文章显示可能有误的提示及中文原文链接。人工草稿独立保存，审核发布后取代机译，后续自动任务不会改写已发布的人工译文，即使人工译文已过期。
- 已有文章可在管理面板点击「补译旧文」并确认。保持页面打开，逐篇补全缺失或过期的机译。已撤回且没有发布版的语言也会补译。遇到额度不足或请求失败时停止，可再次点击续跑。只要有成功发布的译文，结束时统一请求一次重建。
- 单篇自动任务依赖 Next.js 的 `after`，受托管平台函数时长约束。失败不会回滚中文正文。查看服务端日志，修复后用「补译旧文」继续。若只是部署钩子失败，使用「重建新版」即可。停用自动翻译请关闭 `AZURE_TRANSLATOR_F0_ENABLED`，已公开译文仍保留，可在译文管理页撤回。

## 免费托管与切换

1. **保留现站。** 在 Vercel 保持现有 Next.js 项目和 Supabase，先保留旧域名绑定、部署版本和可恢复的内容及附件备份。在旧域名下完成未同步草稿的保存或导出，浏览器本地草稿不会随域名自动迁移。确认经典版新地址和 HTTPS 可用后，再改登录配置。
2. **核对登录。** 在 [Supabase URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls) 中核对 Site URL 和 Redirect URLs。为站长登录添加 `https://blog.suzijay.com/auth/callback` 和 `https://blog.suzijay.com/auth/callback?next=**`，保留 `https://classic.suzijay.com/auth/callback`、既有参数规则和旧域名回调。开发环境使用 `http://localhost:3000/auth/callback`。核对登录和重置邮件返回的域名及目标路径。GitHub OAuth App 的 Authorization callback URL 使用 [Supabase 提供的回调地址](https://supabase.com/docs/guides/auth/social-login/auth-github)。新版沿用站内评论，GitHub 和邮箱是两种登录入口，无需 Giscus。
3. **部署阅读站。** 在 [Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/git-integration/) 选择现有 `ZiYan416/Blog` 仓库、生产分支 `master`。从仓库根目录安装依赖，保留开发依赖，使用 Node.js 22.22.0 或更高版本。按[环境变量表](#环境变量)配置 Astro 对应的地址、公开读取配置和开关。构建命令为 `npm run reader:build && npm run reader:verify`，输出目录为 `reader/dist`。在输出目录中保留 [Worker](https://developers.cloudflare.com/pages/functions/advanced-mode/) 和 [路由清单](https://developers.cloudflare.com/pages/functions/routing/)，构建会将校验过的两个公开源地址写入 Worker，部署时不用再添加同名运行时变量。若本地用 Wrangler 覆盖这两个地址，需同时指向本地实例。
4. **绑定独立域名。** 在 Pages 项目中先[添加自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/) `blog.suzijay.com`，在现有 Vercel 博客项目中添加 `classic.suzijay.com`。在 DNS 服务商按两个项目给出的目标分别添加 `blog` 和 `classic` 的 CNAME。保持 Lunar 根域、`www`、预览与图床记录不变，检查两个新地址的证书及路由。
5. **连通两站。** 在 Vercel 生产环境填写与 Pages 相同的 `READER_CLASSIC_ORIGIN`，再将 `NEXT_PUBLIC_READER_URL` 设为阅读站地址。后者控制正式管理台入口、[Server Actions 允许的来源](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions)、已发布文章的规范链接、互动面板允许嵌入的源和阅读计数来源。为 Pages 的 `master` 分支配置[部署钩子](https://developers.cloudflare.com/pages/configuration/deploy-hooks/)，将私密地址保存在 Vercel 生产环境的 `READER_DEPLOY_HOOK_URL`，重新部署 Next.js。核对同篇互跳、互动面板和分享二维码。
6. **保留旧链接。** 保留原有 `lunalbl.com` 和 `www.lunalbl.com` 的入口，验证旧文章编号、别名及查询参数。以后如需迁移旧域名，先评估图片地址、文章内链和登录回调。

使用现有免费额度，关注 [Pages 构建及资源上限](https://developers.cloudflare.com/pages/platform/limits/)。大陆网络的阅读体验需分别在宽带和移动网络实测。


## 发布、撤稿与回退

- **代码更新。** 如果 Pages 能拉取仓库但收不到 Git 推送，在 Vercel 的 Production 环境开启 `READER_DEPLOY_ON_BUILD`。使用 `npm run build` 时，只有 `master` 的生产构建成功后才会触发 Pages 从该分支拉取源码。钩子请求失败会使这次代码构建报错，先检查 Pages 的部署记录再重试。恢复 Git 自动触发后关闭此开关，避免重复构建。开关不影响后台发布文章和手动重建。
- **正常发布。** 后台保存成功后，公开文章的增改、撤稿、删除、精选状态及关联标签变更可触发重建。仅保存草稿不会把草稿加入静态站。钩子未配置时，需手动构建或在部署平台触发。评论独立更新。
- **检查状态。** 「已提交新版重建请求」只表示钩子已接受请求。等部署成功后，核对正式域名上的正文、索引和 `/sitemap.xml`。若请求超时，先看部署记录。确认没有进行中的部署后，管理员可在[后台文章列表](https://blog.suzijay.com/dashboard/posts)底部点击「重建新版」，无需重新保存文章。直接修改数据库时也需手动触发。
- **构建失败。** 先检查构建日志中的文章编号、公开读取权限和图床响应。空库、分页不完整或正文图片不可用会阻止新构建。上一版静态文件仍可能在线。修复后重新构建，勿把旧的 `dist` 当成本次结果。
- **撤稿。** 数据库写入成功后，仍需等待新部署生效。确认文章编号、别名、标签、搜索索引和站点地图都已移除对应内容。紧急撤稿时先在平台禁用相关公开访问，排查旧部署、历史索引、插图直链及 CDN 缓存。最后一篇公开文章撤下会触发空站保护，此时需主动停止旧站访问。
- **回退。** 可以回到已核验的静态部署，先排除会重新公开撤稿内容的版本。若需退回尚无管理台路由的 Pages 版本，先将 Vercel 回退到未开启旧书签跳转的版本，确认能直接打开原后台。若要回到经典版，清空生产环境中的 `NEXT_PUBLIC_READER_URL` 和 `READER_DEPLOY_HOOK_URL`，重新部署 Next.js，再将读者入口指回经典版。域名跳转、图床和登录设置需分别核对。保留新文章和评论，无需回滚整个数据库。

## 上线验收

先对照两站生产部署的提交号。检查经典版 `/robots.txt` 中的站点地图地址，以及公开文章的 `canonical` 是否指向阅读站同一篇文章。启用留言簿后，经典版 `/api/reader/guestbook` 应返回 200，`Access-Control-Allow-Origin` 应为阅读站的源地址。互动面板 `/interact/guestbook` 的 `frame-ancestors` 也应允许这个源。以上检查无需发评论或写入阅读统计。

1. 在隔离环境演练发布、改稿、保存草稿、撤稿和重试，核对两版地址及搜索结果。用 `npm run reader:verify` 对照当前快照检查文章、标签、旧别名、正文结构、插图、字体和站点地图。
2. 在大陆普通宽带和手机 4G/5G 上分别关闭代理、首次打开正式域名。记录地区、运营商、设备、打开耗时及失败请求。检查目录、标签、年份筛选、中文全文搜索、长文目录、代码与配图。阻断经典版请求后，正文和已生成的阅读资源仍应可用。
3. 单独核对经典版互跳、GitHub 登录弹窗与邮箱登录、评论回复与审核、分享卡片、赞赏和阅读计数。使用已授权的测试账号和测试文章验证写入。启用计数后，按[统计验收步骤](#正式环境的启用步骤)核对阅读端、后台与数据库中的实际变化。

本地构建和预览无法代替上述线上实测。
