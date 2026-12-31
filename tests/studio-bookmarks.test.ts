import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { proxy } from "@/proxy"
import { studioHref } from "@/lib/reader-url"

const classic = "https://classic.suzijay.com"
const reader = "https://blog.suzijay.com"

describe("classic studio bookmarks", () => {
  beforeEach(() => {
    vi.stubEnv("READER_CLASSIC_ORIGIN", classic)
    vi.stubEnv("NEXT_PUBLIC_READER_URL", reader)
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example.invalid")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-only")
  })
  afterEach(() => { vi.unstubAllEnvs() })

  it.each([
    [classic, "/dashboard", "/dashboard"],
    [classic, "/admin/posts/abc/edit", "/admin/posts/abc/edit"],
    [classic, "/admin/sections?kind=gallery&id=new", "/admin/sections?kind=gallery&id=new"],
    [classic, "/dashboard/stats?post=100024&_rsc=temp", "/dashboard/stats?post=100024"],
    [classic, "/?next=%2Fdashboard%2Fposts%3Fview%3Dhistory", "/dashboard/posts?view=history"],
    [classic, "/auth/login?next=%2Fadmin%2Fposts%2Fnew", "/auth/login?next=%2Fadmin%2Fposts%2Fnew"],
    ["https://www.lunalbl.com", "/dashboard/posts", "/dashboard/posts"],
    ["https://lunalbl.com", "/admin", "/dashboard"],
  ])("redirects %s%s directly to the reader", async (origin, path, expected) => {
    const response = await proxy(new NextRequest(origin + path))
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe(reader + expected)
    expect(response.headers.get("cache-control")).toContain("no-store")
  })

  it.each(["/auth/callback?next=%2Finteract%2Fguestbook", "/?next=%2Fpost%2F100024",
    "/?next=%2F%2Fexample.org", "/?next=%2Fdashboard-old", "/?next=%2Fprofile"])(
    "preserves the classic visitor route %s", async path => {
      const result = await proxy(new NextRequest(classic + path))
      expect(result.headers.get("location")).toBeNull()
    }
  )

  it("still checks login on proxied requests and never redirects form submissions to another host", async () => {
    for (const init of [{ headers: { "x-suzijay-studio": "1" } }, { method: "POST" }]) {
      const result = await proxy(new NextRequest(classic + "/dashboard", init))
      expect(result.headers.get("location")).toBe(classic + "/auth/login?next=%2Fdashboard")
    }
  })

  it("keeps preview deployments and local standalone studios on their own hosts", async () => {
    const preview = await proxy(new NextRequest("https://example.vercel.app/dashboard"))
    expect(preview.headers.get("location")).toBe("https://example.vercel.app/auth/login?next=%2Fdashboard")
    expect(studioHref("/dashboard")).toBe(reader + "/dashboard")
    vi.stubEnv("NEXT_PUBLIC_READER_URL", "http://localhost:4321")
    expect(studioHref("/admin/posts/new")).toBe("/admin/posts/new")
  })
})
