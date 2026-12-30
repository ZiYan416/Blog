import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Client } from "@modelcontextprotocol/client"
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio"
import { chromium, expect } from "@playwright/test"

const admin = "http://127.0.0.1:3110"
const reader = "http://127.0.0.1:4332"
const record = admin + "/api/reader/activity"
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" })
const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, locale: "zh-CN", reducedMotion: "reduce" })
const page = await context.newPage()
const site = await context.newPage()
const check = expect.configure({ timeout: 20000 })
const stamp = String(Date.now()).slice(-9)
const problems = []
const events = []
const storage = () => JSON.parse(readFileSync("studio-demo/.local/verify/store.json", "utf8"))
const publicFile = () => readFileSync("reader/.cache/studio-verify/publication.json", "utf8")
const btn = label => page.getByRole("button", { name: label, exact: true })
const mcp = new Client({ name: "review-check", version: "1.0" })
const open = async path => {
  await page.goto(admin + path, { waitUntil: "networkidle" })
  await check(page.locator("body")).toHaveAttribute("data-verification", "isolated")
}
const invoke = async (name, args = {}, fail = false) => {
  const result = await mcp.callTool({ name, arguments: args })
  if (fail) { assert.equal(result.isError, true); return result.content[0].text }
  if (result.isError) throw Error(result.content[0].text)
  return JSON.parse(result.content[0].text)
}
const nextEvent = mode => site.waitForResponse(res => res.url() === record &&
  JSON.parse(res.request().postData()).event === mode && res.status() === 200)
const load = async path => {
  const counted = nextEvent("page")
  await site.goto(reader + path)
  return (await counted).json()
}
const decide = async label => {
  const response = page.waitForResponse(res => res.url() === admin + "/api/reviews" && res.request().method() === "POST")
  await btn(label).click()
  assert.equal((await response).status(), 200)
  await check(page.locator(".writer-preview")).toHaveCount(0)
  await check(page).toHaveURL(admin + "/dashboard/reviews")
}
await context.route("**/*", route => {
  const req = route.request()
  if (![admin, reader, "null"].includes(new URL(req.url()).origin)) return route.abort()
  if (req.url() === record) {
    assert(!req.headers().cookie && !req.headers().referer, "统计不应携带 Cookie 或完整来源")
    events.push(JSON.parse(req.postData()))
  }
  return route.continue()
})
for (const tab of [page, site]) tab.on("pageerror", e => problems.push(e.message))
try {
  await open("/dashboard")
  const current = await site.goto(reader)
  assert.equal(current?.status(), 200)
  await check(site.locator("body")).toHaveAttribute("data-activity", record)
  await mcp.connect(new StdioClientTransport({
    command: process.execPath, args: ["--import", "tsx", "mcp.ts"], cwd: resolve("studio-demo"), env: { BLOG_STUDIO_VERIFY: "1" },
  }))
  const tools = (await mcp.listTools()).tools
  assert.deepEqual(tools.map(t => t.name).sort(), ["get_analytics","list_posts","read_post","review_revision","save_revision"])
  assert.deepEqual(tools.filter(t => !t.annotations.readOnlyHint).map(t => t.name), ["save_revision"])
  const article = { publicId: 100024 }
  const old = await invoke("get_analytics", article)
  const total = old.articles[0].views
  const first = await load("/post/100024")
  assert.equal(first.total, total + 1)
  await check(site.locator("[data-total]")).toHaveText((total + 1).toLocaleString("zh-CN"))
  const finish = nextEvent("finish")
  await site.locator("[data-reading-end]").scrollIntoViewIfNeeded()
  await finish
  await load("/ja/post/100024")
  const reloaded = nextEvent("page")
  await site.reload()
  await reloaded
  await site.waitForTimeout(1200)
  const report = await invoke("get_analytics", article)
  assert.equal(report.totals.pages - old.totals.pages, 3)
  assert.equal(report.totals.reads - old.totals.reads, 1)
  assert.equal(report.totals.finishes - old.totals.finishes, 1)
  assert.equal(report.articles[0].views, total + 1)
  assert(events.some(e => e.language === "ja"))
  console.log("同标签页切语言和刷新累计 3 次浏览、1 次阅读、1 次到达文末，阅读端与 MCP 数字一致")
  // Freeze the one-second timer, then navigate away. The pagehide request must not count a read.
  const quick = await context.newPage()
  const start = new Date()
  await quick.clock.install({ time: start })
  await quick.clock.pauseAt(new Date(+start + 1000))
  await quick.goto(reader + "/post/100024", { waitUntil: "domcontentloaded", referer: "https://github.com/example/repo" })
  await quick.goto("about:blank")
  await quick.clock.resume()
  await quick.close()
  await check.poll(async () => (await invoke("get_analytics", article)).totals.pages).toBe(report.totals.pages + 1)
  const bounced = await invoke("get_analytics", article)
  const github = info => info.sources.find(row => row.label === "GitHub").count
  assert.equal(github(bounced), github(report) + 1)
  assert.equal(bounced.totals.reads, report.totals.reads)
  // Network delivery can succeed even when navigation interrupts the page before it reads the response.
  const delayed = await context.newPage()
  await delayed.addInitScript(endpoint => {
    const send = window.fetch
    window.fetch = async (url, options) => {
      const response = await send(url, options)
      if (url === endpoint && JSON.parse(options.body).read) return new Promise(() => {})
      return response
    }
  }, record)
  const arriving = delayed.waitForResponse(res => res.url() === record && res.status() === 200)
  await delayed.goto(reader + "/post/100024")
  await arriving
  const reopened = delayed.waitForResponse(res => res.url() === record && res.status() === 200)
  await delayed.goto(reader + "/en/post/100024")
  await reopened
  await check(delayed.locator("[data-views]")).toBeVisible()
  const counted = await invoke("get_analytics", article)
  assert.equal(counted.totals.pages - bounced.totals.pages, 2)
  assert.equal(counted.totals.reads - bounced.totals.reads, 1)
  await delayed.close()
  const offline = await context.newPage()
  await offline.route(record, route => route.abort())
  const failed = offline.waitForEvent("requestfailed", req => req.url() === record)
  await offline.goto(reader + "/post/100024")
  await failed
  await check(offline.locator("article#content")).toContainText("openGym")
  await check(offline.locator("[data-views]")).toBeHidden()
  await offline.close()
  console.log("短暂打开只记浏览，来源归类、慢响应切语言去重与统计离线时正常阅读通过")

  const before = await invoke("get_analytics")
  for (const path of ["/post/","/tag/","/notes/","/en/gallery/","/friends/","/guestbook/","/search/"]) await load(path)
  const noMatch = nextEvent("search")
  const secret = "private-term-" + stamp
  await site.locator("#q").fill(secret)
  await noMatch
  const match = nextEvent("search")
  await site.locator("#q").fill("HarmonyOS")
  await match
  assert(!JSON.stringify(events).includes(secret))
  const missing = nextEvent("page")
  await site.goto(reader + "/not-a-page-" + stamp)
  await missing
  assert.equal(events.at(-1).page, "/404/")
  assert(!JSON.stringify(events).includes(stamp))
  await load("/")
  await site.locator(".projects summary").click()
  const project = nextEvent("project")
  await site.locator(".projects [data-project=images]").click({ modifiers: ["Control"] })
  await project
  const after = await invoke("get_analytics")
  assert.equal(after.missing - before.missing, 1)
  assert.equal(after.searches - before.searches, 2)
  assert.equal(after.empty - before.empty, 1)
  const images = info => info.projects.find(row => row.label === "图床").count
  assert.equal(images(after) - images(before), 1)
  assert(!readFileSync("studio-demo/.local/verify/reader-daily.json", "utf8").includes(secret))
  const bad = (origin, data) => page.request.post(record, { headers: { Origin: origin }, data })
  assert.equal((await bad("https://example.invalid", {event:"read",page:"/post/100024"})).status(),403)
  assert.equal((await bad(reader, {event:"read",page:"/post/2147483647"})).status(),404)
  assert.equal((await bad(reader, {event:"read",page:"/post/100024",query:secret})).status(),400)
  console.log("栏目、匿名搜索、404、项目入口、来源检查与无身份请求通过")

  await open("/dashboard/stats")
  const metrics = page.locator(".stats-metric")
  await check(metrics.first().locator("strong")).toHaveText(after.totals.pages.toLocaleString("zh-CN"))
  for (const label of ["近 30 天","全部时间","近 7 天"]) {
    await btn(label).click()
    await check(page.locator(".stats-readout")).toContainText(label)
  }
  await page.getByLabel("搜索统计文章").fill("100024")
  await check(page.locator("a.stats-row")).toHaveCount(1)
  await page.locator("a.stats-row").click()
  await check(page.locator(".stats-article")).toContainText("HarmonyOS")
  await check(metrics.nth(1).locator("strong")).toHaveText(counted.totals.reads.toLocaleString("zh-CN"))
  await page.setViewportSize({ width: 360, height: 812 })
  for (const path of ["/dashboard/stats?post=100024","/dashboard/stats","/dashboard/posts"]) {
    await open(path)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + " 手机出现横向滚动")
  }
  console.log("统计日期筛选、搜索、单篇明细和手机布局通过")
  const adminRequest = (path, data) => page.request.post(admin + path, { headers: { Origin: admin }, data })
  const seed = { title:"待审新文章 " + stamp, content:"这是送审版 " + stamp, summary:"测试新稿人工审核", tags:["博客"] }
  const privateTitle = "私人草稿 " + stamp
  const privatePost = await adminRequest("/api/posts/create", { title: privateTitle, content:"未发布内容", published:false })
  assert(privatePost.ok())
  const hidden = (await privatePost.json()).post
  await invoke("read_post", { publicId: hidden.public_id }, true)
  assert.equal((await invoke("list_posts", {query:privateTitle})).total, 0)
  assert(!JSON.stringify(await invoke("get_analytics")).includes(privateTitle))
  const drafts = JSON.stringify(storage().autosaves)
  const unchanged = publicFile()
  await invoke("save_revision", { ...seed, published: true }, true)
  await invoke("save_revision", { ...seed, content:"![不允许外部图片](https://example.invalid/not-public.png)" }, true)
  const submission = await invoke("save_revision", seed)
  assert(submission.reviewUrl.startsWith(admin + "/dashboard/reviews?id="))
  assert.equal((await invoke("review_revision", { id: submission.id })).status, "pending")
  assert.equal(publicFile(), unchanged)
  const invalid = await adminRequest("/api/reviews", { id: submission.id, action: "publish", content:"替换预览" })
  assert.equal(invalid.status(), 400)
  const untrusted = await page.request.post(admin + "/api/reviews", {
    headers: { Origin: reader }, data:{ id: submission.id, action: "publish" },
  })
  assert.equal(untrusted.status(), 403)
  await open("/dashboard/reviews")
  const queueRow = page.locator(".queue-item").filter({ hasText: seed.title })
  await check(queueRow).toBeVisible()
  await queueRow.getByText("预览稿件").click()
  await check(page.locator(".writer-preview")).toContainText(seed.content)
  await btn("返回列表").click()
  await check(page.locator(".writer-preview")).toHaveCount(0)
  assert.equal(publicFile(), unchanged)
  await open("/dashboard/reviews?id=" + submission.id)
  await decide("确认发布")
  const done = await invoke("review_revision", { id: submission.id })
  assert.equal(done.status, "published")
  const duplicate = await adminRequest("/api/reviews",{ id: submission.id, action: "publish" })
  assert.equal(duplicate.status(), 409)
  const published = { publicId: done.publicId }
  await site.goto(reader + "/post/" + done.publicId)
  await check(site.locator("article#content")).toContainText(seed.content)
  const original = await invoke("read_post", published)
  assert.equal(original.content, seed.content)
  assert.equal(storage().posts.filter(row => row.snapshot.title === seed.title).length, 1)
  console.log("MCP 只读公开文章与统计、拒绝外部图片与替换正文、手机审核新稿、幂等保护通过")

  const changed = { ...published, version:original.version, title:seed.title, content:"修改后内容 " + stamp, summary:"更新正文 " + stamp }
  await invoke("save_revision", { ...changed, version: "outdated" }, true)
  const a = await invoke("save_revision", changed)
  const b = await invoke("save_revision", { ...changed, content:"另一份改动 " + stamp, summary:"其他窗口 " + stamp })
  const diff = await invoke("review_revision", { id: a.id })
  assert(diff.bodyChanged && diff.changes.some(line => line.removed && line.value === seed.content))
  assert.equal((await invoke("read_post",published)).content,seed.content)
  await page.setViewportSize({ width: 1280, height: 850 })
  await open("/dashboard/reviews?id=" + a.id)
  await check(page.locator(".review-diff del")).toContainText(seed.content)
  await check(page.locator(".review-diff ins")).toContainText(changed.content)
  await btn("阅读预览").click()
  await check(page.locator(".review-sheet")).toContainText(changed.content)
  await decide("确认发布")
  assert.equal((await invoke("read_post",published)).content,changed.content)
  assert.equal((await invoke("review_revision",{ id:b.id })).status,"outdated")
  const conflict = await adminRequest("/api/reviews", {id:b.id,action:"publish"})
  assert.equal(conflict.status(),409)
  await open("/dashboard/reviews")
  const other = page.locator(".queue-item").filter({hasText:"其他窗口 " + stamp})
  await check(other).toContainText("原文已更新")
  await other.getByText("退回",{ exact:true }).click()
  await decide("确认退回")
  assert.equal((await invoke("review_revision",{id:b.id})).status,"returned")
  assert.equal((await invoke("read_post",published)).content,changed.content)
  assert.equal(JSON.stringify(storage().autosaves), drafts)
  assert(!publicFile().includes("另一份改动 " + stamp))
  assert(!publicFile().includes(privateTitle))
  console.log("修订对照、不同稿件的版本冲突、人工退回、作者草稿独立、静态内容隔离通过")
  assert.deepEqual(problems, [])
} finally {
  await mcp.close()
  await browser.close()
}
