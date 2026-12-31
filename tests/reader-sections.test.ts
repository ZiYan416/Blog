import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/server/repositories/comments", () => ({ getComments: vi.fn() }))

import { revalidateTag } from "next/cache"
import { GET } from "@/app/api/reader/guestbook/route"
import { changeSection } from "@/features/sections/actions"
import { sectionSchema } from "@/features/sections/model"
import { submitComment } from "@/features/comments/actions"
import { extractManagedImageAssets } from "@/features/posts/image-assets"
import { createClient } from "@/lib/supabase/server"
import { cleanupUnusedImageAssets } from "@/server/image-storage"
import { getComments } from "@/server/repositories/comments"

const id = "6d815c1d-b769-48cf-a515-301be26a1bf4"
const date = "2026-10-01T10:00:00.000Z"
const current = { id, updated_at: date }
const draft = { kind: "notes" as const, text: "摘录", date: "2026-10-01", images: [] }
const row = { ...current, draft, published: draft, published_at: date }
const hook = vi.fn()

function database({ admin = true, loggedIn = true } = {}) {
  const writes = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: row }),
  }
  const account = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: async () => ({ data: { is_admin: admin } }),
  }
  const comments = { insert: vi.fn().mockResolvedValue({ error: null }) }
  const tables = { profiles: account, reader_sections: writes, comments }
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: loggedIn ? { id } : null } }) },
    from: (name: keyof typeof tables) => tables[name],
  } as never)
  return { writes, comments }
}

beforeEach(() => {
  vi.stubEnv("READER_SECTIONS_ENABLED", "true")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example")
  vi.stubEnv("NEXT_PUBLIC_READER_URL", "https://blog.suzijay.com/")
  vi.stubEnv("READER_DEPLOY_HOOK_URL", "https://deploy.example/private")
  vi.stubGlobal("fetch", hook.mockResolvedValue(new Response(null, { status: 202 })))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe("reader section publication", () => {
  it("leaves old installations untouched until both sites opt in", async () => {
    vi.stubEnv("READER_SECTIONS_ENABLED", "false")
    expect(await changeSection({ action: "publish", current, content: draft })).toHaveProperty("error")
    expect((await GET()).status).toBe(404)
    expect(createClient).not.toHaveBeenCalled()
    expect(getComments).not.toHaveBeenCalled()
  })

  it("requires admin rights even if a visitor submits a valid entry", async () => {
    const { writes } = database({ admin: false })
    await expect(changeSection({ action: "publish", current: null, content: draft }))
      .rejects.toMatchObject({ status: 403 })
    expect(writes.insert).not.toHaveBeenCalled()
    expect(hook).not.toHaveBeenCalled()
  })

  it("keeps an existing published snapshot while editing a draft", async () => {
    const { writes } = database()
    await changeSection({ action: "save", current: null, content: draft })
    await changeSection({ action: "save", current, content: { ...draft, text: "修改" } })
    expect(writes.insert.mock.calls[0][0]).not.toHaveProperty("published")
    expect(writes.update.mock.calls[0][0]).not.toHaveProperty("published")
    expect(writes.eq).toHaveBeenCalledWith("updated_at", current.updated_at)
    expect(hook).not.toHaveBeenCalled()
  })

  it("publishes only after a successful save, and withdraws without deleting drafts", async () => {
    const { writes } = database()
    await changeSection({ action: "publish", current, content: draft })
    expect(writes.update).toHaveBeenCalledWith(expect.objectContaining({ draft, published: draft }))
    expect(writes.maybeSingle).toHaveBeenCalledBefore(vi.mocked(revalidateTag))
    const result = await changeSection({ action: "withdraw", current })
    expect(writes.update.mock.calls[1][0]).toEqual({
      updated_at: expect.any(String), published: null, published_at: null,
    })
    expect(result.error).toBeUndefined()
    expect(revalidateTag).toHaveBeenCalledWith("sections", { expire: 0 })
    expect(revalidateTag).toHaveBeenCalledTimes(2)
    expect(hook).not.toHaveBeenCalled()
  })

  it("rejects stale changes without triggering a build", async () => {
    const { writes } = database()
    writes.maybeSingle.mockResolvedValueOnce({ data: null })
    const result = await changeSection({ action: "publish", current, content: draft })
    expect(result.error).toContain("别处更新")
    expect(hook).not.toHaveBeenCalled()
  })

  it("allows only supported image sources and valid public links", async () => {
    const { writes } = database()
    const album = { kind: "gallery" as const, title: "秋", date: "2026-10-01", images: [] }
    expect(sectionSchema.safeParse(album).success).toBe(false)
    const content = { ...album, images: [{ url: "https://other.example/photo.webp", caption: "秋" }] }
    expect(await changeSection({ action: "publish", current: null, content })).toHaveProperty("error")
    expect(writes.insert).not.toHaveBeenCalled()
    for (const url of ["javascript:alert(1)", "http://example.com", "https://user@example.com"]) {
      expect(sectionSchema.safeParse({ kind: "friends", title: "站点", url, description: "" }).success).toBe(false)
    }
  })

  it("preserves photos used by either version when an article removes them", async () => {
    const original = "https://img.lunalbl.com/file/blog/album/original.webp"
    const revision = "https://img.lunalbl.com/file/blog/album/revision.webp"
    const pictures = (url: string) => ({ ...draft, images: [{ url, caption: "" }] })
    const candidates = extractManagedImageAssets("![a](" + original + ")", revision)
    expect(candidates).toHaveLength(2)
    const range = vi.fn().mockResolvedValueOnce({
      count: 1, data: [{ ...row, draft: pictures(revision), published: pictures(original) }],
    }).mockResolvedValueOnce({ data: null, error: { message: "offline" } })
    const section = { select: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range }
    const posts = { select: async () => ({ data: [] }) }
    const db = { from: (table: string) => table === "posts" ? posts : section } as never
    const result = await cleanupUnusedImageAssets(db, candidates)
    expect(result.skippedReferenced.sort()).toEqual([original, revision])
    const offline = await cleanupUnusedImageAssets(db, candidates)
    expect(offline.failed.map(f => f.code)).toEqual(["IMAGE_REFERENCE_CHECK_FAILED", "IMAGE_REFERENCE_CHECK_FAILED"])
    expect(hook).not.toHaveBeenCalled()
  })
})

describe("guestbook moderation", () => {
  const form = new FormData()
  form.set("content", "  申请友链  ")

  it("does not accept anonymous submissions or bypass moderation", async () => {
    const anon = database({ admin: false, loggedIn: false })
    expect(await submitComment("guestbook", form)).toHaveProperty("error")
    expect(anon.comments.insert).not.toHaveBeenCalled()
    const { comments } = database({ admin: false })
    expect(await submitComment("guestbook", form, id)).toEqual({ success: true, approved: false })
    expect(comments.insert).toHaveBeenCalledWith({
      user_id: id, post_id: null, is_guestbook: true, content: "申请友链", approved: false, parent_id: id,
    })
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it("keeps old article comments available without the guestbook schema", async () => {
    vi.stubEnv("READER_SECTIONS_ENABLED", "false")
    const { comments } = database()
    expect(await submitComment("guestbook", form)).toHaveProperty("error")
    expect(await submitComment(id, form)).toEqual({ success: true, approved: true })
    expect(comments.insert).toHaveBeenCalledTimes(1)
    expect(comments.insert).toHaveBeenCalledWith(expect.objectContaining({ post_id: id }))
    expect(comments.insert.mock.calls[0][0]).not.toHaveProperty("is_guestbook")
  })

  it("invalidates public replies immediately and exports no email or private profile fields", async () => {
    database()
    await submitComment("guestbook", form)
    expect(revalidateTag).toHaveBeenCalledWith("comments", { expire: 0 })
    const message = {
      id, content: "测试", parent_id: null, created_at: date, approved: true, reply_count: 0,
      profiles: { display_name: "读者", email: "private@example.invalid", avatar_url: null, bio: "个人简介" },
    }
    vi.mocked(getComments).mockResolvedValue([{ ...message, replies: [{ ...message, parent_id: id, id: "reply" }] }])
    const response = await GET()
    expect(getComments).toHaveBeenCalledWith(null)
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://blog.suzijay.com")
    const value = { id, name: "读者", content: "测试", date, replies: [] }
    expect(await response.json()).toEqual([{ ...value, replies: [{ ...value, id: "reply" }] }])
  })
})
