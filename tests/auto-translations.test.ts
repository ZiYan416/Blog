import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { after } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { autoPublishTranslations, schedulePostTranslations } from "@/server/auto-translations"
import { publicationChanged } from "@/server/cache"

vi.mock("server-only", () => ({}))
vi.mock("next/server", () => ({ after: vi.fn() }))
vi.mock("@/server/cache", () => ({ publicationChanged: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

const id = "14f81e40-e954-4c15-9ecd-4777967fa9b2"
const updated = "2026-12-29T10:00:00Z"
const source = {
  id, public_id: 100024, slug: "demo", title: "标题", excerpt: null, content: "## 正文",
  translation_revision: 2, published: true,
}
const previous = {
  post_id: id, source_revision: 1, title: "Title", excerpt: "", content: "## Old", updated_at: updated,
}

function database(published: object[] = [], visible = true) {
  const read = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: {
      ...source, published: visible, post_translations: published,
      post_translation_drafts: [{ ...previous, locale: "ja", content: "PRIVATE NOTE" }],
    } })),
  }
  const rpc = vi.fn((name, args) => ({
    single: async () => ({ data: {
      ...previous, is_machine: true, source_revision: args.p_source_revision, locale: args.p_locale,
      title: args.p_title, content: args.p_content,
    } }),
  }))
  const client = { from: vi.fn(() => read), rpc }
  return { client: client as unknown as Awaited<ReturnType<typeof createClient>>, rpc, read }
}

const send = vi.fn(async (url: string, init: RequestInit) => {
  const to = new URL(url).searchParams.get("to")
  const payload = JSON.parse(String(init.body)) as {Text: string}[]
  return Response.json(payload.map(({Text}) => ({ translations: [{ to, text: to + Text }] })))
})

beforeEach(() => {
  vi.stubEnv("READER_TRANSLATIONS_ENABLED", "true")
  vi.stubEnv("AZURE_TRANSLATOR_F0_ENABLED", "true")
  vi.stubEnv("AZURE_TRANSLATOR_KEY", "mock-key")
  vi.stubGlobal("fetch", send)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("automatic translation publication", () => {
  it("leaves the existing database and publication path alone when disabled or missing credentials", async () => {
    const { client, read } = database()
    for (const key of ["READER_TRANSLATIONS_ENABLED", "AZURE_TRANSLATOR_F0_ENABLED", "AZURE_TRANSLATOR_KEY"]) {
      const prior = process.env[key]
      vi.stubEnv(key, "")
      schedulePostTranslations(client, id)
      expect(await autoPublishTranslations(client, id)).toEqual({ published: 0, errors: [] })
      vi.stubEnv(key, prior)
    }
    expect(after).not.toHaveBeenCalled()
    expect(read.select).not.toHaveBeenCalled()
  })

  it("rechecks published status after the original response and never sends a withdrawn post", async () => {
    const { client, rpc } = database([], false)
    schedulePostTranslations(client, id)
    const task = vi.mocked(after).mock.calls[0][0]
    if (typeof task !== "function") throw new Error("Expected deferred translation")
    await task()
    expect(send).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
    expect(publicationChanged).not.toHaveBeenCalled()
  })

  it("auto-publishes both languages, ignores private draft text and refreshes the public cache once", async () => {
    const { client, rpc } = database()
    schedulePostTranslations(client, id)
    expect(send).not.toHaveBeenCalled()
    const task = vi.mocked(after).mock.calls[0][0]
    if (typeof task !== "function") throw new Error("Expected deferred translation")
    await task()
    expect(send).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(send.mock.calls)).not.toContain("PRIVATE NOTE")
    expect(rpc).toHaveBeenCalledTimes(2)
    for (const locale of ["en", "ja"]) {
      expect(rpc).toHaveBeenCalledWith("publish_machine_translation", {
        p_post_id: id, p_source_revision: 2, p_locale: locale, p_expected_updated_at: null,
        p_title: locale + "标题", p_excerpt: "", p_content: "## " + locale + "正文",
      })
    }
    expect(publicationChanged).toHaveBeenCalledTimes(1)
    expect(publicationChanged).toHaveBeenCalledWith("posts")
  })

  it("protects manual publications and refreshes only outdated machine content", async () => {
    const { client, rpc } = database([
      { ...previous, locale: "en", is_machine: false },
      { ...previous, locale: "ja", is_machine: true },
    ])
    expect(await autoPublishTranslations(client, id)).toEqual({published: 1, errors: []})
    expect(send).toHaveBeenCalledOnce()
    expect(rpc).toHaveBeenCalledWith("publish_machine_translation",
      expect.objectContaining({ p_locale: "ja", p_expected_updated_at: updated }))
  })

  it("skips current machine releases and stops on exhausted quota without publishing partial text", async () => {
    const { client, rpc } = database([{ ...previous, source_revision: 2, locale: "ja", is_machine: true }])
    expect((await autoPublishTranslations(client, id)).published).toBe(1)
    expect(rpc).toHaveBeenCalledOnce()
    expect(send).toHaveBeenCalledOnce()
    send.mockResolvedValueOnce(new Response("secret", { status: 429 }))
    const fresh = database()
    const result = await autoPublishTranslations(fresh.client, id)
    expect(result.published).toBe(0)
    expect(result.errors.join()).toContain("额度")
    expect(result.errors.join()).not.toContain("secret")
    expect(send).toHaveBeenCalledTimes(2)
    expect(fresh.rpc).not.toHaveBeenCalled()
  })
})
