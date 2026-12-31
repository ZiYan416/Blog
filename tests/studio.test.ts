import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { revalidateTag } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { changeSettings } from "@/features/studio/settings-action"
import { defaultSiteSettings, homeIntro, siteSettings } from "@/features/studio/settings"
import { mergeWorkingCopies } from "@/features/studio/posts"
import { extractManagedImageAssets } from "@/features/posts/image-assets"
import { cleanupUnusedImageAssets } from "@/server/image-storage"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const version = "2026-12-01T00:00:00.000Z"
const content = defaultSiteSettings("https://img.suzijay.com")
const hook = vi.fn()

function database(admin = true) {
  const settings = {
    select: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { draft: content, published: null, updated_at: version } }),
  }
  const profiles = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: async () => ({ data: { is_admin: admin } }),
  }
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "owner" } } }) },
    from: (name: string) => name === "profiles" ? profiles : settings,
  } as never)
  return settings
}

beforeEach(() => {
  vi.stubEnv("READER_SECTIONS_ENABLED", "true")
  vi.stubEnv("READER_DEPLOY_HOOK_URL", "https://deploy.example/private")
  vi.stubGlobal("fetch", hook.mockResolvedValue(new Response(null, { status: 202 })))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe("site settings", () => {
  it("falls back per translated field, keeping user text as text", () => {
    const en = { greeting: "  ", byline: "Hello", bio: "" }
    const settings = siteSettings.parse({ ...content, en })
    expect(homeIntro(settings, "en")).toEqual({ ...content.zh, byline: "Hello" })
    expect(homeIntro(settings, "ja")).toEqual(content.ja)
    expect(siteSettings.safeParse({ ...content, zh: en }).success).toBe(false)
    for (const home of ["javascript:void(0)", "https://name:password@example.com/", "http://example.com", "/"]) {
      expect(siteSettings.safeParse({ ...content, links: { ...content.links, home } }).success).toBe(false)
    }
  })

  it("does not access the old database until enabled and restricts settings to admins", async () => {
    vi.stubEnv("READER_SECTIONS_ENABLED", "false")
    const change = { content, version: null, action: "publish" as const }
    expect(await changeSettings(change)).toHaveProperty("error")
    expect(createClient).not.toHaveBeenCalled()
    vi.stubEnv("READER_SECTIONS_ENABLED", "true")
    const db = database(false)
    await expect(changeSettings(change)).rejects.toMatchObject({ status: 403 })
    expect(db.insert).not.toHaveBeenCalled()
    expect(hook).not.toHaveBeenCalled()
  })

  it("saves only the working fields and refuses to republish stale settings", async () => {
    const db = database()
    await changeSettings({ action: "save", version, content })
    expect(db.update).toHaveBeenCalledWith({ draft: content, updated_at: expect.any(String) })
    expect(db.eq).toHaveBeenCalledWith("updated_at", version)
    db.maybeSingle.mockResolvedValueOnce({ data: null })
    expect((await changeSettings({ action: "publish", version, content })).error).toContain("已在别处更新")
    expect(hook).not.toHaveBeenCalled()
    await changeSettings({ action: "publish", version: null, content })
    expect(db.insert).toHaveBeenCalledWith({ draft: content, published: content, updated_at: expect.any(String) })
    expect(revalidateTag).toHaveBeenCalledWith("settings", { expire: 0 })
    expect(revalidateTag).toHaveBeenCalledTimes(1)
    expect(hook).not.toHaveBeenCalled()
  })
})

it("lists the author's latest working title without hiding the published post", () => {
  const post = { id: "one", public_id: 100010, title: "Public", published: true, updated_at: version }
  const rows = mergeWorkingCopies([post], [
    { post_id: "one", title: "Working title", updated_at: "2026-12-03T00:00:00Z" },
    { post_id: null, title: "New", updated_at: "2026-12-02T00:00:00Z" },
  ])
  expect(rows[0]).toMatchObject({ id: "one", title: "Working title", revision: true, published: true })
  expect(rows[1]).toMatchObject({ id: null, published: false, title: "New" })
  expect(post.title).toBe("Public")
})

it("keeps images referenced by a private revision", async () => {
  vi.stubEnv("READER_SECTIONS_ENABLED", "false")
  const url = "https://img.lunalbl.com/file/blog/working/cover.webp"
  const db = { from: (table: string) => ({
    select: async () => ({ data: table === "post_autosaves" ? [{ cover_image: url, content: "" }] : [] }),
  }) } as never
  const result = await cleanupUnusedImageAssets(db, extractManagedImageAssets("", url))
  expect(result.skippedReferenced).toEqual([url])
  expect(hook).not.toHaveBeenCalled()
})

it("preserves an image reused as an avatar after it leaves an article", async () => {
  vi.stubEnv("READER_SECTIONS_ENABLED", "false")
  const url = "https://img.lunalbl.com/file/blog/shared/photo.webp"
  const db = { from: (table: string) => ({
    select: async () => ({ data: table === "profiles" ? [{ avatar_url: url }] : [] }),
  }) } as never
  const result = await cleanupUnusedImageAssets(db, extractManagedImageAssets("", url))
  expect(result.skippedReferenced).toEqual([url])
  expect(result.deleted).toHaveLength(0)
})
