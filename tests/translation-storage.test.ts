import { createClient } from "@supabase/supabase-js"
import { describe, expect, it, vi } from "vitest"
import type { Database } from "@/db/database.types"
import {
  getTranslationState,
  publishMachineTranslation,
  publishTranslation,
  saveTranslationDraft,
  withdrawTranslation,
  type Translation,
} from "@/server/translations"

vi.mock("server-only", () => ({}))

const id = "00000000-0000-4000-a000-000000c00003"
const saved: Translation = {
  post_id: id,
  locale: "en",
  source_revision: 2,
  title: "Title",
  excerpt: "",
  content: "Draft",
  updated_at: "2026-12-29T10:11:12.123456+00:00",
}

function withResponse(status: number, payload?: unknown) {
  const request = vi.fn<typeof fetch>(async () =>
    status === 204 ? new Response(null, { status }) : Response.json(payload, { status })
  )
  const client = createClient<Database>("https://example.invalid", "test-anon", {
    global: { fetch: request },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return { client, request }
}

describe("translation storage", () => {
  it("loads source, independent drafts and older releases in a single database request", async () => {
    const source = {
      id, public_id: 100024, slug: "post", title: "标题", content: "正文",
      excerpt: null, published: true, translation_revision: 2,
    }
    const old = { ...saved, source_revision: 1, content: "Published", is_machine: true }
    const { client, request } = withResponse(200, [{
      ...source, post_translation_drafts: [saved], post_translations: [old],
    }])
    expect(await getTranslationState(client, id)).toEqual({ source, drafts: [saved], published: [old] })
    expect(request).toHaveBeenCalledOnce()
    const params = new URL(String(request.mock.calls[0][0])).searchParams
    expect(params.get("id")).toBe("eq." + id)
    expect(params.get("select")).toMatch(/post_translations\([^)]*is_machine\)/)
    expect(params.get("select")).not.toMatch(/post_translation_drafts\([^)]*is_machine\)/)
  })

  it("distinguishes an unknown article from a deployment missing the migration", async () => {
    expect(await getTranslationState(withResponse(200, []).client, id)).toBeNull()
    const { client } = withResponse(400, { code: "PGRST200", message: "relationship not found" })
    await expect(getTranslationState(client, id)).rejects.toMatchObject({ status: 503 })
  })

  it("uses precise database timestamps for optimistic edits and never submits draft text for publication", async () => {
    const draft = withResponse(200, saved)
    const manual = { ...saved, is_machine: false }
    const release = withResponse(200, manual)
    expect(await saveTranslationDraft(draft.client, saved, null)).toEqual(saved)
    expect(await publishTranslation(release.client, id, "en", 2, saved.updated_at)).toEqual(manual)
    const [save] = draft.request.mock.calls
    const [publish] = release.request.mock.calls
    expect(String(save[0])).toMatch(/\/rpc\/save_post_translation_draft$/)
    expect(JSON.parse(String(save[1]?.body))).toMatchObject({ p_expected_updated_at: null, p_content: "Draft" })
    expect(String(publish[0])).toMatch(/\/rpc\/publish_post_translation$/)
    expect(JSON.parse(String(publish[1]?.body))).toEqual({
      p_post_id: id, p_locale: "en", p_source_revision: 2, p_expected_updated_at: saved.updated_at,
    })
    const withdrawal = withResponse(204)
    await withdrawTranslation(withdrawal.client, id, "en", saved.updated_at)
    expect(String(withdrawal.request.mock.calls[0][0])).toMatch(/\/rpc\/withdraw_post_translation$/)
  })

  it.each([null, saved.updated_at])("publishes machine text against the observed release %s", async expected => {
    const machine = { ...saved, is_machine: true }
    const { client, request } = withResponse(200, machine)
    expect(await publishMachineTranslation(client, saved, expected)).toEqual(machine)
    expect(request).toHaveBeenCalledOnce()
    const [url, init] = request.mock.calls[0]
    expect(String(url)).toMatch(/\/rpc\/publish_machine_translation$/)
    expect(JSON.parse(String(init?.body))).toEqual({
      p_post_id: id, p_locale: "en", p_source_revision: 2, p_title: "Title",
      p_excerpt: "", p_content: "Draft", p_expected_updated_at: expected,
    })
  })

  it("never reports machine output as reviewed or accepts an unmarked automatic release", async () => {
    const machine = withResponse(200, { ...saved, is_machine: true })
    await expect(publishTranslation(machine.client, id, "en", 2, saved.updated_at)).rejects.toMatchObject({ status: 500 })
    await expect(publishMachineTranslation(withResponse(200, saved).client, saved, null))
      .rejects.toMatchObject({ status: 500 })
  })

  it.each([["PT409", 409], ["PT422", 422], ["42501", 403], ["P0002", 404]] as const)(
    "surfaces %s without exposing database error text or automatically retrying",
    async (code, status) => {
      const { client, request } = withResponse(status, { code, message: "untrusted database response" })
      await expect(publishTranslation(client, id, "en", 2, saved.updated_at)).rejects.toMatchObject({
        status, message: expect.not.stringContaining("untrusted"),
      })
      expect(request).toHaveBeenCalledOnce()
    }
  )
})
