import { expect, test } from "@playwright/test"

test("sign-in stays disabled until its scripts load", async ({ page }) => {
  let resume!: () => void
  const waiting = new Promise<void>(resolve => { resume = resolve })
  await page.route("**/_next/static/**/*.js*", async route => {
    await waiting
    await route.continue()
  })
  const email = page.getByLabel("邮箱", { exact: true })
  const submit = page.getByRole("button", { name: "登录", exact: true })
  try {
    await page.goto("/dashboard", { waitUntil: "commit" })
    await expect(page.locator("form")).toHaveAttribute("method", "post")
    await expect(email).toBeDisabled()
    await expect(submit).toBeDisabled()
    await expect(page.getByRole("button", { name: "使用 GitHub 登录" })).toBeDisabled()
  } finally {
    resume()
  }
  await expect(email).toBeEnabled({ timeout: 15000 })
  await expect(submit).toBeEnabled()
})

test("a cancelled studio login returns to the same domain and the original section", async ({ page, baseURL }) => {
  await page.goto("/auth/callback?error=access_denied&next=%2Fdashboard%2Fstats%3Fpost%3D100024")
  const login = new URL(page.url())
  expect(login.origin).toBe(new URL(baseURL!).origin)
  expect(login.pathname).toBe("/auth/login")
  expect(login.searchParams.get("next")).toBe("/dashboard/stats?post=100024")
  await expect(page.getByRole("alert").filter({ hasText: "登录未完成" })).toBeVisible()
})

test("the studio login keeps the requested destination and has no classic navigation", async ({ page }) => {
  const next = "/admin/sections?kind=gallery&id=new"
  await page.goto(next)
  await expect(page).toHaveURL(/\/auth\/login\?next=/)
  expect(new URL(page.url()).searchParams.get("next")).toBe(next)
  await expect(page).toHaveTitle("站长登录 · Suzi Jay的博客")
  await expect(page.getByRole("heading", { name: "站长登录" })).toBeVisible()
  await expect(page.getByRole("button", { name: "使用 GitHub 登录" })).toBeVisible()
  await expect(page.getByRole("button", { name: "注册" })).toHaveCount(0)
  await expect(page.locator("nav")).toHaveCount(0)
  const pass = page.getByLabel("密码", { exact: true })
  await expect(pass).toHaveAttribute("type", "password")
  await page.getByRole("button", { name: "显示密码" }).click()
  await expect(pass).toHaveAttribute("type", "text")
  await page.getByRole("button", { name: "忘记密码？" }).click()
  await expect(page.getByRole("heading", { name: "找回密码" })).toBeVisible()
  await expect(pass).toHaveCount(0)
  await page.getByRole("button", { name: "返回登录" }).click()
  await expect(pass).toHaveAttribute("type", "password")
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
