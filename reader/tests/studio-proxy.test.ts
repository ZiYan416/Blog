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

const routed = (path: string) => !routes.exclude.some(rule =>
  rule.endsWith("/*") ? path.startsWith(rule.slice(0, -1)) : rule === path
)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("studio on the reader domain", () => {
  it("serves shared assets directly and routes reader and studio paths", () => {
    for (const path of ["/moon.webp", "/fonts/latin.woff2", "/blog-mark.svg", "/link-icons/github.com.png",
      "/blog.webmanifest", "/en/blog.webmanifest", "/ja/blog.webmanifest"]) {
      expect(routed(path), path).toBe(false)
    }
    for (const path of ["/", "/post/100024", "/archive/", "/_media/cover/digest", "/dashboard", "/dashboard/posts", "/admin/sections", "/admin/posts/new",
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

describe("anonymous reading through Pages", () => {
  const tasks: Promise<unknown>[] = []
  const ctx = { waitUntil(work: Promise<unknown>) { tasks.push(work) } }
  function caches() {
    tasks.length = 0
    const copies = new Map<string, Response>()
    const put = vi.fn(async (key: Request, value: Response) => { copies.set(key.url, value) })
    vi.stubGlobal("caches", { default: {
      put, match: async (key: Request) => copies.get(key.url)?.clone(),
    } })
    return { copies, put }
  }

  it("shares anonymous HTML for at most one short interval and never forwards filters, identity or a body", async () => {
    const { copies } = caches()
    const fetcher = vi.fn(async (target: URL, options: RequestInit) => {
      expect(target.origin).toBe(backend)
      expect(target.pathname).toBe("/api/reader/public")
      expect([...target.searchParams.entries()]).toEqual([["path", "/search/"]])
      expect(options.headers).toBeUndefined()
      expect(options.body).toBeUndefined()
      return new Response("<main>Search</main>", { headers: { vary: "RSC, Next-Router-Prefetch" } })
    })
    vi.stubGlobal("fetch", fetcher)
    const start = await studio.fetch(new Request(site + "/search/?q=private", { headers: {
      cookie: "session=private", authorization: "Bearer secret", referer: site + "/dashboard",
    } }), bindings, ctx)
    await Promise.all(tasks)
    expect(await start.text()).toBe("<main>Search</main>")
    expect(start.headers.get("cache-control")).toBe("no-store")
    expect(copies.get(site + "/search/")?.headers.get("cache-control")).toMatch(/^public, max-age=(?:[12]?\d|30)$/)
    expect(copies.get(site + "/search/")?.headers.has("vary")).toBe(false)
    const head = await studio.fetch(new Request(site + "/search/?q=other", {method:"HEAD"}), bindings, ctx)
    expect(await head.text()).toBe("")
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it("keeps studio credentials, form writes and dynamic failures out of the shared cache", async () => {
    const { put } = caches()
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response("failed", { status: 503 }))
      .mockResolvedValueOnce(new Response("bad", { headers: { "set-cookie": "session" } }))
    vi.stubGlobal("fetch", fetcher)
    for (const status of [404,503,502]) {
      const response = await studio.fetch(new Request(site + "/post/100024"), bindings, ctx)
      expect(response.status).toBe(status)
    }
    const write = await studio.fetch(new Request(site + "/dashboard-notes", { method: "POST" }), bindings, ctx)
    expect(write.status).toBe(405)
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(put).not.toHaveBeenCalled()
    expect(bindings.ASSETS.fetch).not.toHaveBeenCalled()
  })

  it("preserves the old slug on the same reading domain, refusing external redirects", async () => {
    const { put } = caches()
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, {
      status: 302, headers: { location: "/en/post/100024" },
    })).mockResolvedValueOnce(Response.redirect("https://example.com/", 302))
      .mockResolvedValueOnce(Response.redirect(backend + "/auth/login", 307)))
    const request = new Request(site + "/en/post/old?q=1")
    const result = await studio.fetch(request, bindings, ctx)
    expect(result.headers.get("location")).toBe(site + "/en/post/100024?q=1")
    expect((await studio.fetch(request, bindings, ctx)).status).toBe(502)
    expect((await studio.fetch(request, bindings, ctx)).status).toBe(502)
    expect(put).not.toHaveBeenCalled()
  })
})
