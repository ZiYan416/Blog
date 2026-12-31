import { createServer } from "node:http"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/server/auto-translations", () => ({ schedulePostTranslations: vi.fn() }))
vi.mock("@/server/image-storage", () => ({ cleanupUnusedImageAssets: vi.fn() }))

import { POST } from "@/app/api/posts/create/route"
import { PUT } from "@/app/api/posts/[slug]/update/route"
import { DELETE } from "@/app/api/posts/[slug]/delete/route"
import { revalidatePath, revalidateTag } from "next/cache"
import { toggleFeaturedStatus } from "@/features/posts/actions"
import { setPostArchive } from "@/features/studio/archive-action"
import { archiveConflict } from "@/features/studio/archive"
import { deleteTag, updateTag } from "@/features/tags/actions"
import { readerUrl } from "@/lib/reader-url"
import { createClient } from "@/lib/supabase/server"
import { schedulePostTranslations } from "@/server/auto-translations"
import { submitReaderBuild } from "@/server/reader-deploy-hook"

const version = { id: "id", updated_at: "2026-12-28T13:00:00Z" }

function postRequest(method: string, published: boolean, withdraw = false) {
  return new NextRequest("http://localhost/api/posts" + (withdraw ? "?intent=withdraw" : ""), {
    method,
    headers: method === "PUT" ? { "If-Match": '"id:2026-12-28T13:00:00Z"' } : {},
    body: JSON.stringify({ title: "Example", content: "Text", published }),
  })
}

function mockDatabase({ published = false, admin = true } = {}) {
  const post = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { ...version, published, content: "Text" } }),
    update: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { ...version, published, content: "Text" } }),
  }
  const tables = {
    posts: post,
    profiles: { ...post, single: async () => ({ data: { is_admin: admin } }) },
    tags: { ...post, single: async () => ({ data: { id: "tag" } }) },
  }
  const rpc = vi.fn((_name: string, args: { p_published: boolean }) => ({
    single: async () => ({ data: { published: args.p_published } }),
  }))
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "author" } } }) },
    from: (table: keyof typeof tables) => tables[table],
    rpc,
  } as never)
  return { rpc, post }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe("classic to reader URLs", () => {
  it("preserves public ids and leaves unconfigured production sites alone", () => {
    vi.stubEnv("NEXT_PUBLIC_READER_URL", "")
    expect(readerUrl("/post/100024")).toBe("http://localhost:4321/post/100024")
    vi.stubEnv("NODE_ENV", "production")
    expect(readerUrl("/")).toBeNull()
    vi.stubEnv("NEXT_PUBLIC_READER_URL", "https://blog.suzijay.com/")
    expect(readerUrl("/post/100024")).toBe("https://blog.suzijay.com/post/100024")
    expect(() => readerUrl("//other.example/")).toThrow()
  })

  it.each(["http://blog.example", "https://blog.example/path", "https://user@blog.example"])(
    "does not embed an invalid reader origin %s", value => {
      vi.stubEnv("NEXT_PUBLIC_READER_URL", value)
      expect(() => readerUrl("/")).toThrow()
    },
  )
})

describe("reader rebuild on code release", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "master")
    vi.stubEnv("READER_DEPLOY_ON_BUILD", "true")
    vi.stubEnv("READER_DEPLOY_HOOK_URL", "https://deploy.example/private-hook")
  })

  it.each([
    ["VERCEL_ENV", "preview"],
    ["VERCEL_ENV", ""],
    ["VERCEL_GIT_COMMIT_REF", "develop"],
    ["READER_DEPLOY_ON_BUILD", "false"],
  ])("skips requests when %s is %s", async (key, value) => {
    const send = vi.fn()
    vi.stubGlobal("fetch", send)
    vi.stubEnv(key, value)
    await import("../scripts/rebuild-reader")
    expect(send).not.toHaveBeenCalled()
  })

  it("requests a single rebuild on the production branch", async () => {
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
    vi.stubGlobal("fetch", send)
    await import("../scripts/rebuild-reader")
    expect(send).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledWith(new URL("https://deploy.example/private-hook"),
      expect.objectContaining({ method: "POST", redirect: "error" }))
  })

  it("does not retry a commit already submitted to Pages", async () => {
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 304 }))
    vi.stubGlobal("fetch", send)
    await import("../scripts/rebuild-reader")
    expect(send).toHaveBeenCalledOnce()
  })

  it("fails the release without exposing the hook URL or response body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private-hook", { status: 503 })))
    await expect(import("../scripts/rebuild-reader")).rejects.toThrow(/^阅读站重建请求失败：部署服务返回 HTTP 503$/)
  })
})

describe("content publication is independent from code deployment", () => {
  const params = { params: Promise.resolve({ slug: "example" }) }
  const send = vi.fn()
  beforeEach(() => {
    vi.stubGlobal("fetch", send.mockResolvedValue(new Response(null, { status: 202 })))
    vi.stubEnv("READER_DEPLOY_HOOK_URL", "https://deploy.example/secret")
  })

  it("does not invalidate public content for a draft", async () => {
    mockDatabase()
    await POST(postRequest("POST", false))
    await PUT(postRequest("PUT", false), params)
    await DELETE(new Request("http://localhost"), params)
    await toggleFeaturedStatus("id", false)
    expect(revalidateTag).not.toHaveBeenCalledWith("posts", expect.anything())
    expect(send).not.toHaveBeenCalled()
  })

  const ids = ["14f81e40-e954-4c15-9ecd-4777967fa9b2", "273d8f05-b557-4b76-9fa0-880a8f302c03"]
  it.each([true, false])("commits an archive change (%s) once, invalidates the lists and never requests a deployment", async archived => {
    const { rpc } = mockDatabase({ published: true })
    rpc.mockReturnValueOnce({ error: null } as never)
    expect(await setPostArchive({ ids, archived })).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_post_archive", { p_ids: ids, p_archived: archived })
    expect(rpc).toHaveBeenCalledBefore(vi.mocked(revalidateTag))
    expect(revalidateTag).toHaveBeenCalledWith("posts", { expire: 0 })
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/posts")
    expect(send).not.toHaveBeenCalled()
  })

  it("rejects unauthorized, duplicate and outdated archive requests without publishing anything", async () => {
    const guest = mockDatabase({ admin: false })
    expect(await setPostArchive({ ids, archived: true })).toHaveProperty("error")
    expect(guest.rpc).not.toHaveBeenCalled()
    const { rpc } = mockDatabase()
    expect(await setPostArchive({ ids: [ids[0], ids[0]], archived: true })).toHaveProperty("error")
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockReturnValueOnce({ error: { code: "PT409" } } as never)
    expect(await setPostArchive({ ids, archived: true })).toEqual({ error: archiveConflict })
    expect(revalidateTag).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it("publishes created and previously private posts only after the database write", async () => {
    const { rpc } = mockDatabase()
    const response = await POST(postRequest("POST", true))
    expect(response.ok).toBe(true)
    expect(await response.json()).not.toHaveProperty("readerBuild")
    expect(rpc).toHaveBeenCalledBefore(vi.mocked(revalidateTag))
    await PUT(postRequest("PUT", true), params)
    expect(vi.mocked(revalidateTag).mock.calls.filter(([tag]) => tag === "posts")).toHaveLength(2)
    expect(send).not.toHaveBeenCalled()
  })

  it("stores the reviewed or generated description separately from the public Markdown", async () => {
    const { rpc } = mockDatabase()
    const content = "# 开头\n\n![封面](https://example.org/cover.png)\n\n~~~sh\necho 1\n~~~\n\n正文里的导语。"
    const publish = (excerpt: string | null) => POST(new NextRequest("http://localhost/api/posts/create", {
      method: "POST", body: JSON.stringify({ title: "文章", content, excerpt, published: true }),
    }))
    for (const excerpt of [null, "   ", "自己写的摘要。"]) {
      expect((await publish(excerpt)).ok).toBe(true)
      expect(rpc).toHaveBeenLastCalledWith("create_post_with_tags", expect.objectContaining({
        p_excerpt: excerpt?.trim() || "正文里的导语。", p_content: content, p_published: true,
      }))
    }
    expect(revalidatePath).toHaveBeenCalledWith("/sitemap.xml")
    expect(send).not.toHaveBeenCalled()
  })

  it("schedules translations only on publication or source changes", async () => {
    const { post, rpc } = mockDatabase()
    const saved = { ...version, title: "Title", excerpt: "Summary", content: "Original", published: true }
    rpc.mockImplementation(() => ({ single: async () => ({ data: saved }) }))
    await POST(postRequest("POST", true))
    await PUT(postRequest("PUT", true), params)
    expect(schedulePostTranslations).toHaveBeenCalledTimes(2)
    post.maybeSingle.mockResolvedValueOnce({ data: saved })
    await PUT(postRequest("PUT", true), params)
    expect(schedulePostTranslations).toHaveBeenCalledTimes(2)
    post.maybeSingle.mockResolvedValueOnce({ data: { ...saved, content: "Previous" } })
    await PUT(postRequest("PUT", true), params)
    expect(schedulePostTranslations).toHaveBeenCalledTimes(3)
    rpc.mockImplementation(() => ({ single: async () => ({ data: { ...saved, published: false } }) }))
    await PUT(postRequest("PUT", false), params)
    await POST(postRequest("POST", false))
    expect(schedulePostTranslations).toHaveBeenCalledTimes(3)
  })

  it("keeps public posts public when an older client submits a private draft to update", async () => {
    const { rpc } = mockDatabase({ published: true })
    const response = await PUT(postRequest("PUT", false), params)
    expect(response.status).toBe(409)
    expect(rpc).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it("distinguishes a missing article from a failed read and never publishes either", async () => {
    const { post, rpc } = mockDatabase({ published: true })
    const report = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      post.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "offline" } })
        .mockResolvedValueOnce({ data: null, error: null })
      expect((await PUT(postRequest("PUT", true), params)).status).toBe(500)
      expect((await PUT(postRequest("PUT", true), params)).status).toBe(404)
      expect(rpc).not.toHaveBeenCalled()
    } finally {
      report.mockRestore()
    }
  })

  it("rejects stale or missing versions both before and during publication", async () => {
    const { rpc } = mockDatabase({ published: true })
    const stale = postRequest("PUT", true)
    stale.headers.set("If-Match", '"id:2020-01-01T00:00:00Z"')
    expect((await PUT(stale, params)).status).toBe(409)
    const missing = postRequest("PUT", true)
    missing.headers.delete("If-Match")
    expect((await PUT(missing, params)).status).toBe(428)
    expect(rpc).not.toHaveBeenCalled()
    rpc.mockImplementationOnce(() => ({ single: async () => ({ data: { published: false }, error: { code: "PT409" } }) }))
    expect((await PUT(postRequest("PUT", true), params)).status).toBe(409)
    expect(rpc).toHaveBeenCalledWith("update_reviewed_post", expect.objectContaining({ p_expected_updated_at: version.updated_at }))
    expect(send).not.toHaveBeenCalled()
  })

  it("expires cached content on public edits, withdrawal, deletion, featured and tag changes", async () => {
    mockDatabase({ published: true })
    await PUT(postRequest("PUT", true), params)
    await PUT(postRequest("PUT", false, true), params)
    await DELETE(new Request("http://localhost"), params)
    await toggleFeaturedStatus("id", false)
    await updateTag("id", "Name")
    await deleteTag("id")
    expect(vi.mocked(revalidateTag).mock.calls.filter(([tag]) => tag === "posts")).toHaveLength(6)
    expect(revalidateTag).toHaveBeenCalledWith("posts", { expire: 0 })
    expect(send).not.toHaveBeenCalled()
  })

  it("rejects non-admin and invalid writes before invalidating public content", async () => {
    mockDatabase({ admin: false })
    expect(revalidateTag).not.toHaveBeenCalled()
    expect((await POST(postRequest("POST", true))).status).toBe(403)
    mockDatabase()
    expect((await POST(new NextRequest("http://localhost", { method: "POST", body: "{}" }))).status).toBe(400)
    expect(send).not.toHaveBeenCalled()
  })

  it("does not leak the endpoint on transport errors", async () => {
    send.mockRejectedValueOnce(new TypeError("failed: https://deploy.example/secret"))
    const result = await submitReaderBuild(process.env.READER_DEPLOY_HOOK_URL!)
    expect(result?.status).toBe("failed")
    expect(JSON.stringify(result)).not.toContain("secret")
  })
})

it("posts to the deployment service without sending the article or credentials", async () => {
  const requests: string[] = []
  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url} ${req.headers["content-length"]}`)
    res.writeHead(202).end()
  })
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })
  try {
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("Missing test server port")
    vi.stubEnv("READER_DEPLOY_HOOK_URL", `http://127.0.0.1:${address.port}/rebuild`)
    expect(await submitReaderBuild(process.env.READER_DEPLOY_HOOK_URL!)).toEqual({ status: "accepted" })
    expect(requests).toEqual(["POST /rebuild 0"])
  } finally {
    server.close()
  }
})
