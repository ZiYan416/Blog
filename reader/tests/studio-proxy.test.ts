import { afterEach, describe, expect, it, vi } from "vitest"
import studio from "../public/_worker.js"
import routes from "../public/_routes.json"

const site = "https://blog.suzijay.com"
const backend = "https://classic.suzijay.com"
const bindings = {
  READER_SITE_ORIGIN: site,
  READER_CLASSIC_ORIGIN: backend,
  ASSETS: { fetch: vi.fn(async () => new Response("static")) },
}

const routed = (path: string) => routes.include.some(rule =>
  rule.endsWith("/*") ? path.startsWith(rule.slice(0, -1)) : rule === path
)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("studio on the reader domain", () => {
  it("limits Pages Functions to management, auth and required assets", () => {
    for (const path of ["/", "/en/", "/archive/", "/post/100024", "/search/", "/media/cover.webp", "/_astro/site.js", "/api/reader/activity", "/dashboard-notes"]) {
      expect(routed(path), path).toBe(false)
    }
    for (const path of ["/dashboard", "/dashboard/posts", "/admin/sections", "/admin/posts/new",
      "/api/posts/autosave", "/api/posts/slug/update", "/api/admin/comments/id", "/api/upload-image",
      "/auth/login", "/auth/callback", "/auth/reset-password", "/_next/static/chunks/app.js",
      "/fonts/studio-wenkai.woff2", "/icon.svg", "/apple-icon.png"]) {
      expect(routed(path), path).toBe(true)
    }
  })

  it("does not expose the live studio on an unrelated Pages preview host", async () => {
    const fetcher = vi.fn()
    vi.stubGlobal("fetch", fetcher)
    const response = await studio.fetch(new Request("https://test.pages.dev/dashboard"), bindings)
    expect(await response.text()).toBe("static")
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("keeps a deep link, separate session cookies, and the login redirect on the reader", async () => {
    const path = "/admin/sections?kind=gallery&id=new"
    const redirect = "/auth/login?next=" + encodeURIComponent(path)
    const fetcher = vi.fn(async (request: Request, init?: RequestInit) => {
      expect(request.url).toBe(backend + path)
      expect(request.headers.get("cookie")).toBe("session=test")
      expect(init?.redirect).toBe("manual")
      const headers = new Headers({ location: backend + redirect, "cache-control": "public" })
      headers.append("set-cookie", "part0=one; Path=/; HttpOnly")
      headers.append("set-cookie", "part1=two; Path=/; HttpOnly")
      return new Response(null, { status: 307, headers })
    })
    vi.stubGlobal("fetch", fetcher)
    const response = await studio.fetch(new Request(site + path, { headers: { cookie: "session=test" } }), bindings)
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe(site + redirect)
    expect(response.headers.getSetCookie()).toHaveLength(2)
    expect(response.headers.get("cache-control")).toContain("no-store")
  })

  it("preserves a same-origin write and rejects a cross-origin form before forwarding", async () => {
    const fetcher = vi.fn(async (req: Request) => {
      expect(req.method).toBe("POST")
      expect(req.headers.get("origin")).toBe(site)
      expect(req.headers.get("next-action")).toBe("test-action")
      expect(await req.text()).toBe("editor data")
      return new Response("updated")
    })
    vi.stubGlobal("fetch", fetcher)
    const submit = (origin: string) => studio.fetch(new Request(site + "/dashboard/posts", {
      method: "POST", headers: { origin, "next-action": "test-action" }, body: "editor data",
    }), bindings)
    expect((await submit("https://other.example")).status).toBe(403)
    expect(await (await submit(site)).text()).toBe("updated")
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it("keeps cacheable static chunks free of the session", async () => {
    vi.stubGlobal("fetch", async (req: Request) => {
      expect(req.headers.has("cookie")).toBe(false)
      expect(req.headers.has("authorization")).toBe(false)
      return new Response("js", { headers: { "cache-control": "public, immutable" } })
    })
    const response = await studio.fetch(new Request(site + "/_next/static/main.js", {
      headers: { cookie: "session=test", authorization: "Bearer local-fixture" },
    }), bindings)
    expect(response.headers.get("cache-control")).toBe("public, immutable")
  })
})
