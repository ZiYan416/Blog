import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { chromium, expect } from "@playwright/test"

const admin = "http://127.0.0.1:3110"
const reader = "http://127.0.0.1:4332"
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : "chrome" })
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: "zh-CN" })
const page = await context.newPage()
const site = await context.newPage()
const problems = []
const unexpected = []
await context.route("**/*", async route => {
  const { origin } = new URL(route.request().url())
  if ([admin, reader, "null"].includes(origin)) return route.continue()
  unexpected.push(origin)
  return route.abort()
})
for (const tab of [page, site]) {
  tab.setDefaultTimeout(60000)
  tab.on("pageerror", e => problems.push(tab.url() + " " + (e.stack ?? e.message).slice(0, 880)))
  tab.on("console", m => {
    if (m.type() === "error") problems.push(m.text().slice(-900))
  })
  tab.on("response", res => {
    if (res.status() >= 400) console.error("HTTP", res.status(), res.url().slice(0, 95))
  })
}
let accept = true
let dialogCount = 0
page.on("dialog", dialog => {
  dialogCount++
  return accept ? dialog.accept() : dialog.dismiss()
})
const stamp = Date.now().toString().slice(-9)
const name = "本机验收 " + stamp
const first = "已发布的正文 " + stamp
const changed = "只保存在修订中的内容 " + stamp
const photo = "reader/public/moonwatcher.webp"
const check = expect.configure({ timeout: 30000 })
const button = label => page.getByRole("button", { name: label, exact: true })
const open = async path => {
  await page.goto(admin + path, { waitUntil: "domcontentloaded" })
  await check(page.locator("body")).toHaveAttribute("data-verification", "isolated")
  await check(page.getByRole("main")).toBeVisible()
  await check(page.locator("body")).not.toContainText(/本机演示|试用提示|演示样例/)
  await page.waitForLoadState("networkidle")
}
const home = async (path = "/") => {
  const res = await site.goto(reader + path, { waitUntil: "domcontentloaded" })
  assert.equal(res?.status(), 200, path)
  await check(site.locator("body")).not.toContainText(/本机演示|Local demo|ローカルデモ/)
  await check(site.locator("main")).toBeVisible()
}
const saved = (match, method, action) => Promise.all([
  page.waitForResponse(r => r.url().includes(match) && r.request().method() === method).then(response => {
    assert(response.ok(), match + " HTTP " + response.status())
    return response
  }),
  action(),
]).then(results => results[0])
const edit = async title => {
  await open("/dashboard/posts")
  const line = page.locator(".studio-line").filter({ hasText: title }).first()
  await line.locator("a").first().click()
  await check(page.getByLabel("文章标题")).toHaveValue(title)
}
const saveLocation = () => page.waitForURL(admin + "/dashboard/posts")
const snap = () => readFileSync("reader/.cache/studio-verify/publication.json", "utf8")
try {
  await open("/dashboard")
  await home()
  const rail = page.locator(".studio-rail")
  await page.setViewportSize({ width: 1920, height: 980 })
  assert.equal((await rail.boundingBox()).x,0)
  await button("收起侧栏").click()
  assert((await rail.boundingBox()).width < 100)
  await button("展开侧栏").click()
  await page.setViewportSize({ width: 1440, height: 960 })
  console.log("双站已就绪，验证使用独立目录")
  await open("/admin/posts/new")
  await check(button("存草稿")).toBeEnabled()
  await page.getByLabel("文章标题").fill(name)
  await page.locator('.ProseMirror[contenteditable="true"]').fill(first)
  await button("发布设置").click()
  const cover = await saved("/api/upload-image", "POST", () =>
    page.getByLabel("选择封面文件").setInputFiles(photo)).then(response => response.json())
  await check(page.getByLabel("文章封面图片地址")).toHaveValue(cover.url)
  const created = await saved("/api/posts/create", "POST", () => button("存草稿").click()).then(response => response.json())
  await saveLocation()
  await check(page.locator(".studio-line").filter({ hasText: name })).toContainText("草稿")
  assert(!snap().includes(first))
  const id = created.post.public_id
  const postPath = "/post/" + id
  await home()
  await check(site.locator("body")).not.toContainText(name)
  console.log("草稿可重开，阅读站未包含草稿或未发布照片")
  await edit(name)
  await check(page.locator(".ProseMirror")).toContainText(first)
  await site.goto("about:blank")
  await button("发布").click()
  await check(page.getByRole("dialog")).toContainText(first)
  await saved("/update", "PUT", () => button("确认发布").click())
  await saveLocation()
  await home()
  await check(site.locator("body")).toContainText(name)
  await check(site.locator('.entries li[data-id="' + id + '"] .entry-cover')).toHaveAttribute("src",cover.url)
  await home(postPath)
  await check(site.locator("#content")).toContainText(first)
  assert((await site.request.get(reader + cover.url)).ok())
  console.log("新文章、封面、首页和独立文章地址可访问", id)

  await open("/dashboard/posts")
  const archiveButton = button("归档《" + name + "》")
  const initialDialogs = dialogCount
  const second = page.locator('.studio-archive[aria-label^="归档"]').filter({ hasNotText: name }).nth(1)
  const secondLabel = await second.getAttribute("aria-label")
  assert(secondLabel && secondLabel !== "归档《" + name + "》")
  await archiveButton.click()
  await button(secondLabel).click()
  await check(page.getByText("已归档 2 篇文章。")).toBeVisible()
  await button("撤销").click()
  await check(archiveButton).toBeEnabled()
  await check(button(secondLabel)).toBeEnabled()
  assert.equal(dialogCount, initialDialogs, "单篇归档和撤销不应弹窗")
  await archiveButton.click()
  await check(button("撤销")).toBeEnabled()
  await check(button("恢复《" + name + "》")).toBeVisible()
  await home()
  await check(site.locator(".entries")).not.toContainText(name)
  for (const prefix of ["", "/en", "/ja"]) {
    await home(prefix + "/post/")
    await check(site.locator(".entries [data-id='" + id + "']")).toHaveCount(0)
    await home(prefix + "/search/")
    await check(site.locator(".entries [data-id='" + id + "']")).toHaveCount(0)
    const file = await site.locator("[data-search]").getAttribute("data-search")
    assert(!(await (await site.request.get(reader + file)).text()).includes(first))
    await home(prefix + "/archive/")
    await check(site.locator(".entries [data-id='" + id + "']")).toContainText(name)
    await home(prefix + postPath)
    await check(site.locator("#content")).toContainText(first)
    await check(site.locator(".story-cover img")).toHaveAttribute("src", cover.url)
    await check(site.locator(".story .back")).toHaveAttribute("href", prefix + "/archive/")
  }
  await button("历史归档").click()
  await button("恢复《" + name + "》").click()
  await check(page.getByText("已恢复 1 篇文章。")).toBeVisible()
  await button("已发布").click()
  await button("批量归档").click()
  const boxes = page.locator(".studio-entry input[type=checkbox]")
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  const beforeBatch = dialogCount
  accept = false
  await button("归档所选（2）").click()
  await check(button("归档所选（2）")).toBeVisible()
  accept = true
  await button("归档所选（2）").click()
  assert.equal(dialogCount, beforeBatch + 2, "每次批量操作只确认一次")
  await check(page.getByText("已归档 2 篇文章。")).toBeVisible()
  await button("历史归档").click()
  await button("批量恢复").click()
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  await button("恢复所选（2）").click()
  await check(page.getByText("已恢复 2 篇文章。")).toBeVisible()
  await home()
  await check(site.locator(".entries")).toContainText(name)
  console.log("单篇与批量归档、取消和恢复，三语列表、搜索、原链接和封面通过")
  await edit(name)
  const secondTab = await context.newPage()
  secondTab.setDefaultTimeout(60000)
  await secondTab.goto(page.url(), { waitUntil: "networkidle" })
  await check(secondTab.locator("body")).toHaveAttribute("data-verification","isolated")
  await secondTab.getByRole("button", {name:"更新发布",exact:true}).click()
  await check(secondTab.getByRole("dialog")).toBeVisible()
  await page.locator(".ProseMirror").fill(changed)
  await saved("/api/posts/autosave", "PUT", () => button("存草稿").click())
  await check(page.getByText("修订草稿已保存").first()).toBeVisible()
  await home(postPath)
  await check(site.locator("#content")).toContainText(first)
  assert(!snap().includes(changed))
  await edit(name)
  await button("恢复内容").click()
  await check(page.locator(".ProseMirror")).toContainText(changed)
  await site.goto("about:blank")
  await button("更新发布").click()
  await check(page.locator(".review-diff ins")).toContainText(changed)
  await check(page.locator(".review-diff del")).toContainText(first)
  await button("继续编辑").click()
  assert(!snap().includes(changed))
  await button("更新发布").click()
  await saved("/update", "PUT", () => button("确认发布").click())
  await saveLocation()
  await home(postPath)
  const oldIndex = JSON.parse(snap()).config.search
  await check(site.locator("#content")).toContainText(changed)
  const [conflicted] = await Promise.all([
    secondTab.waitForResponse(r => r.url().endsWith("/update") && r.request().method() === "PUT"),
    secondTab.getByRole("button", { name: "确认发布", exact: true }).click(),
  ])
  assert.equal(conflicted.status(), 409)
  await check(secondTab.getByText("文章已在其他页面更新", { exact: false }).first()).toBeVisible()
  assert(snap().includes(changed))
  await secondTab.close()
  console.log("保存修订、恢复、版本对照和并发发布保护通过")
  await edit(name)
  await check(page.locator(".ProseMirror")).toContainText(changed)
  await check(button("更新发布")).toBeEnabled()
  await check(button("恢复内容")).toHaveCount(0)
  await button("发布设置").click()
  accept = false
  await button("撤下").click()
  await home(postPath)
  accept = true
  await site.goto("about:blank")
  await saved("intent=withdraw", "PUT", () => button("撤下").click())
  await saveLocation()
  assert(!snap().includes(changed))
  const response = await site.request.get(reader + postPath)
  assert.equal(response.status(), 404)
  assert.equal((await site.request.get(reader + oldIndex)).status(), 404)
  const search = JSON.parse(snap()).config.search
  assert(!(await (await site.request.get(reader + search)).text()).includes(changed))
  console.log("撤下取消和确认、404 与搜索移除通过")
  const greeting = "今天也写一点。" + stamp
  await open("/dashboard/settings")
  await check(button("存草稿")).toBeDisabled()
  await check(page.getByText("与公开版本一致")).toHaveCount(0)
  await page.getByLabel("问候", { exact: true }).fill(greeting)
  await check(page.getByText("有修改未保存")).toBeVisible()
  accept = false
  await page.locator(".studio-rail").getByText("工作台", { exact: true }).click()
  await check(page.getByLabel("问候", { exact: true })).toHaveValue(greeting)
  accept = true
  await button("English").click()
  await page.getByLabel("问候", { exact: true }).fill("")
  await page.getByLabel("短句", { exact: true }).fill("Local writing " + stamp)
  await button("日本語").click()
  await page.getByRole("textbox", { name: "引文", exact: true }).fill("テスト " + stamp)
  await check(page.locator(".studio-proof blockquote")).toHaveText("テスト " + stamp)
  const photoLink = "https://img.suzijay.com/test-" + stamp
  await page.getByLabel("图床", { exact: true }).fill(photoLink)
  await button("存草稿").click()
  await check(page.getByRole("status").filter({ hasText: "草稿已保存" })).toBeVisible()
  await check(page.getByText("草稿已保存，尚未发布")).toBeVisible()
  await check(button("存草稿")).toBeDisabled()
  assert(!snap().includes(greeting))
  await open("/dashboard/settings")
  await check(page.getByLabel("问候", { exact: true })).toHaveValue(greeting)
  await site.goto("about:blank")
  await button("发布设置").click()
  await check(page.getByRole("status").filter({ hasText: "设置已发布" })).toBeVisible()
  await check(button("发布设置")).toBeDisabled()
  await check(page.locator(".studio-heading [role=status]")).toHaveCount(0)
  await home("/en/")
  await check(site.locator(".intro h1")).toHaveText(greeting)
  await check(site.locator(".byline")).toHaveText("Local writing " + stamp)
  await home("/ja/")
  await check(site.locator("blockquote.bio")).toHaveText("テスト " + stamp)
  await home()
  await check(site.locator(".projects a").nth(1)).toHaveAttribute("href", photoLink)
  assert.notEqual(JSON.parse(snap()).config.imageHost, photoLink)
  console.log("设置草稿及发布、三语字段回退、图床导航与存储分离通过")
  for (const kind of ["notes", "gallery", "friends"]) {
    const value = "本机栏目 " + kind + " " + stamp
    const link = "/admin/sections?kind=" + kind
    await open(link + "&id=new")
    if (kind === "notes") await page.getByLabel("碎片内容").fill(value)
    else await page.getByLabel(kind === "gallery" ? "相册名称" : "站点名称").fill(value)
    if (kind === "friends") {
      await page.getByLabel("站点网址").fill("https://suzijay.com/test-" + stamp)
      await page.getByLabel("一句话简介").fill("仅在自动测试目录可见")
    } else {
      await page.locator('input[type="file"]').setInputFiles(photo)
      await check(page.getByLabel("图注 1")).toBeVisible()
      await page.getByLabel("图注 1").fill(value + " 配图")
    }
    await button("存草稿").click()
    await check(page.getByRole("status").filter({ hasText: "草稿已保存" })).toBeVisible()
    assert(!snap().includes(value))
    await site.goto("about:blank")
    await button("发布").click()
    await check(page.getByRole("status").filter({ hasText: "已发布" })).toBeVisible()
    await home("/" + kind + "/")
    await check(site.locator("main")).toContainText(value)
    await open(link)
    await page.locator("main aside button").filter({ hasText: value }).click()
    await site.goto("about:blank")
    await button("撤下").click()
    await check(page.getByRole("status").filter({ hasText: "已撤下" })).toBeVisible()
    assert(!snap().includes(value))
    console.log(kind, "草稿、发布、读者页、撤下通过")
  }

  async function sendMessage(message, mode) {
    if (mode === "friend") {
      await site.locator("[data-mode=friend]").click()
      await site.locator('[name=site]').fill(message)
      await site.locator('[name=url]').fill("https://suzijay.com/")
      await site.locator('input[name=description]').fill("友链申请演示")
    } else {
      if (mode === "reply") await site.locator("#thread article").first().getByRole("button", { name: "回复" }).first().click()
      await site.locator("#book textarea").fill(message)
    }
    await site.locator('#book button[type="submit"]').click()
    await site.locator("[data-local-send]").click()
    await check(site.locator("#receipt")).not.toBeEmpty()
    await check(site.locator("#thread")).not.toContainText(message)
    await open("/dashboard")
    await check(page.locator(".studio-inbox")).toContainText(message)
    await open("/dashboard/comments")
    await check(page.locator("main")).toContainText(message)
    await button("批准").first().click()
    await check(page.locator("main")).not.toContainText(message)
    await site.reload({ waitUntil: "domcontentloaded" })
    await check(site.locator("#thread")).toContainText(message)
    console.log("审核后可见", mode)
  }

  await home("/guestbook/")
  await sendMessage("本机留言 " + stamp, "message")
  await sendMessage("本机回复 " + stamp, "reply")
  await sendMessage("本机友链 " + stamp, "friend")
  await home("/post/100024")
  await sendMessage("文章评论 " + stamp, "article")
  await home("/guestbook/")
  await check(site.locator("#thread")).not.toContainText("文章评论 " + stamp)
  console.log("本机留言、回复、友链申请、独立文章评论与审核通过")

  for (const old of ["/dashboard/users", "/dashboard/profile"]) {
    await open(old)
    await check(page).toHaveURL(admin + "/dashboard")
    await check(page.locator("body")).not.toContainText(/用户管理|个人账号/)
  }
  const cookie = (await context.cookies(admin + "/api/reader/guestbook")).find(item => item.name === "reader-visitor")
  assert(cookie?.httpOnly, "留言仍能区分访客")
  await open("/dashboard/comments")
  await page.locator(".studio-tabs button").filter({ hasText: "已批准" }).click()
  await page.getByLabel("来源").selectOption("friends")
  await check(page.locator("main")).toContainText("本机友链 " + stamp)
  await check(page.locator("main")).not.toContainText("文章评论 " + stamp)
  await check(page.locator(".member-avatar").first()).toBeVisible()
  await open("/dashboard/posts")
  const articleStats = page.locator(".studio-counts").filter({ has: page.locator("svg") })
  await check(articleStats.first()).toBeVisible()
  await page.locator(".studio-counts[aria-label*='HarmonyOS Lite Wearable']").click()
  await check(page.getByRole("heading", { name: "文章统计" })).toBeVisible()
  await check(page.locator(".stats-metric").last().locator("strong")).not.toHaveText("0")
  console.log("精简导航、保留审核头像、友链申请筛选与文章评论统计通过")

  await page.setViewportSize({ width: 375, height: 812 })
  await open("/dashboard")
  await button("打开导航").click()
  await page.locator("dialog").getByText("相册", { exact: true }).click()
  await check(page.locator("main h1")).toHaveText("相册")
  await button("切换日夜模式").click()
  await page.reload()
  await check(page.locator("html")).toHaveClass(/dark/)
  for (const url of ["/dashboard", "/dashboard/posts", "/admin/posts/new", "/dashboard/settings",
    "/admin/sections?kind=notes", "/admin/sections?kind=gallery", "/admin/sections?kind=friends", "/dashboard/comments",
    "/dashboard/reviews", "/dashboard/stats", "/dashboard/stats?post=100024"]) {
    await open(url)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert(overflow <= 0, "窄屏横向溢出 " + url + " " + overflow)
  }
  console.log("手机导航、夜间偏好与十一个窄屏页面检查通过")
  const original = JSON.parse(readFileSync("studio-demo/.local/verify/store.json", "utf8")).posts
    .find(post => post.public_id === 100024)
  await open("/admin/posts/" + original.id + "/edit")
  await button("更新发布").click()
  await check(page.locator(".review-diff")).toContainText("与上次保存的内容一致")
  await button("阅读预览").click()
  const repeatedLinks = page.locator(".review-sheet .markdown-article p").filter({ hasText: "Issue #1070" })
  await check(repeatedLinks.locator(".link-favicon")).toHaveCount(1)
  await button("继续编辑").click()

  await open("/admin/posts/new")
  await check(button("存草稿")).toBeEnabled()
  await button("更多格式").click()
  await check(page.getByRole("menuitem", { name: "代码块" })).toBeVisible()
  await page.keyboard.press("Escape")
  const rich = page.locator(".writer-rich .ProseMirror")
  const source = page.locator(".writer-source textarea")
  async function pastePhoto(field, file) {
    await field.focus()
    const uploaded = await saved("/api/upload-image", "POST", () =>
      field.evaluate((element, bytes) => {
        const clipboardData = new DataTransfer()
        const content = Uint8Array.from(atob(bytes), c => c.charCodeAt(0))
        clipboardData.items.add(new File([content], "picture.webp", { type: "image/webp" }))
        element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }))
      }, readFileSync(file).toString("base64")))
    return (await uploaded.json()).url
  }
  await rich.fill("插图校验")
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  const firstImage = await pastePhoto(rich, "reader/public/moon.webp")
  await check(rich.locator('img[src*="/media/"]')).toHaveCount(1)
  await button("切换到源码模式").click()
  await check(source).toBeVisible()
  assert((await source.inputValue()).includes(firstImage))
  await source.press("Control+End")
  const secondImage = await pastePhoto(source, photo)
  await check.poll(async () => (await source.inputValue()).includes(secondImage)).toBe(true)
  await page.setViewportSize({ width: 1240, height: 820 })
  await page.getByTitle("分栏编辑").click()
  await check(source).toBeVisible()
  await check(rich.locator('img[src*="/media/"]')).toHaveCount(2)
  await page.setViewportSize({ width: 360, height: 780 })
  await check(rich).toBeVisible()
  await check(source).toBeHidden()
  await button("预览文章").click()
  await check(page.locator(".review-sheet .markdown-article img")).toHaveCount(2)
  assert(!snap().includes("插图校验"))
  console.log("原文对照、链接图标、手机工具栏、富文本和源码粘贴图片、分栏自适应通过")
  assert.deepEqual(unexpected, [])
  assert.deepEqual(problems, [])
} catch (error) {
  console.error("当前页面", page.url(), site.url())
  console.error((await page.locator("body").innerText()).slice(-580), problems.slice(-2), unexpected)
  throw error
} finally {
  await browser.close()
}
