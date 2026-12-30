// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TranslationEditor } from "@/features/translations/components/translation-editor"
import { editTranslation } from "@/features/translations/actions"
import { translationsEnabled } from "@/features/translations/config"
import type { TranslationCommand, TranslationResult, TranslationState } from "@/features/translations/model"
import { createClient } from "@/lib/supabase/server"
import { invalidatePublishedPosts } from "@/server/cache"
import {
  saveTranslationDraft, publishTranslation, withdrawTranslation, TranslationStorageError, type Translation,
} from "@/server/translations"

vi.mock("@/features/translations/config", () => ({ translationsEnabled: vi.fn() }))
vi.mock("@/server/translations", () => ({
  saveTranslationDraft: vi.fn(), publishTranslation: vi.fn(), withdrawTranslation: vi.fn(),
  TranslationStorageError: class extends Error {},
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/server/cache", () => ({ invalidatePublishedPosts: vi.fn() }))

const source = {
  id: "14f81e40-e954-4c15-9ecd-4777967fa9b2", public_id: 100024, slug: "demo",
  title: "中文标题", excerpt: "中文摘要", content: "## 中文原文", published: true, translation_revision: 2,
}
const draft: Translation = {
  post_id: source.id, locale: "en", source_revision: 2, title: "English title",
  excerpt: "Summary", content: "## English", updated_at: "2026-12-29T10:00:00Z",
}
const live = { ...draft, is_machine: false, title: "Earlier title", updated_at: "2026-12-29T09:00:00Z" }
const initial: TranslationState = { source, drafts: [draft], published: [live] }
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name })
const title = () => screen.getByLabelText<HTMLInputElement>("译文标题")
const action = () => vi.fn<(input: TranslationCommand) => Promise<TranslationResult>>()

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe("manual translation editor", () => {
  it("retains separate work in progress per language without touching the live translation", async () => {
    const save = action().mockResolvedValue({
      ok: true, type: "save", translation: { ...draft, locale: "ja", title: "日本語", excerpt: "", content: "" },
    })
    render(<TranslationEditor initial={initial} action={save} />)
    expect(screen.getByLabelText<HTMLTextAreaElement>("原文 Markdown").value).toBe(source.content)
    fireEvent.change(title(), { target: { value: "Work in progress" } })
    expect(button("审核并发布").disabled).toBe(true)
    await userEvent.click(button("日文"))
    expect(title().value).toBe("")
    fireEvent.change(title(), { target: { value: "日本語" } })
    await userEvent.click(button("保存草稿"))
    expect(save).toHaveBeenCalledExactlyOnceWith({
      type: "save", locale: "ja", postId: source.id, sourceRevision: 2,
      title: "日本語", content: "", excerpt: "", expectedUpdatedAt: null,
    })
    expect(button("审核并发布").disabled).toBe(true)
    await userEvent.click(button("英文"))
    expect(title().value).toBe("Work in progress")
    expect(button("撤回译文")).toBeTruthy()
    expect(save).toHaveBeenCalledOnce()
  })

  it("requires an explicit review and withdraws only the approved version", async () => {
    const publish = action()
      .mockResolvedValueOnce({ ok: true, type: "publish", translation: draft })
      .mockResolvedValueOnce({ ok: true, type: "withdraw" })
    render(<TranslationEditor initial={initial} action={publish} />)
    await userEvent.click(button("审核并发布"))
    expect(screen.getByRole("alertdialog").textContent).toContain(draft.content)
    await userEvent.click(button("取消"))
    expect(publish).not.toHaveBeenCalled()
    await userEvent.click(button("审核并发布"))
    await userEvent.click(button("确认发布"))
    expect(publish).toHaveBeenCalledWith({
      type: "publish", locale: "en", postId: source.id, sourceRevision: 2, expectedUpdatedAt: draft.updated_at,
    })
    await userEvent.click(button("撤回译文"))
    await userEvent.click(button("确认撤回"))
    expect(publish).toHaveBeenLastCalledWith({
      type: "withdraw", locale: "en", postId: source.id, expectedUpdatedAt: draft.updated_at,
    })
    await waitFor(() => expect(screen.queryByRole("button", { name: "撤回译文" })).toBeNull())
    expect(title().value).toBe(draft.title)
  })

  it("shows stale source versions, blocks publication, and keeps local edits on conflict", async () => {
    const save = action().mockResolvedValue({ ok: false, error: "原文或译文已变更" })
    render(<TranslationEditor initial={{ ...initial, source: { ...source, translation_revision: 3 } }} action={save} />)
    expect(screen.getByRole("alert").textContent).toContain("原文已更新至第 3 版")
    expect(button("审核并发布").disabled).toBe(true)
    fireEvent.change(title(), { target: { value: "Revised" } })
    await userEvent.click(button("保存草稿"))
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      type: "save", sourceRevision: 3, expectedUpdatedAt: draft.updated_at,
    }))
    expect(await screen.findByText("原文或译文已变更")).toBeTruthy()
    expect(title().value).toBe("Revised")
  })

  it("does not publish a translation while its source is private", () => {
    render(<TranslationEditor initial={{ ...initial, source: { ...source, published: false } }} action={action()} />)
    expect(button("审核并发布").disabled).toBe(true)
  })
})

describe("translation server action", () => {
  const save: TranslationCommand = {
    type: "save", postId: source.id, locale: "en", expectedUpdatedAt: null,
    sourceRevision: 2, title: draft.title, content: draft.content, excerpt: draft.excerpt,
  }

  it("does not query the database when disabled, rejects invalid data and checks admin access", async () => {
    vi.mocked(translationsEnabled).mockReturnValue(false)
    expect((await editTranslation(save)).ok).toBe(false)
    vi.mocked(translationsEnabled).mockReturnValue(true)
    expect((await editTranslation({ ...save, sourceRevision: 0 })).ok).toBe(false)
    expect(createClient).not.toHaveBeenCalled()
    vi.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: null } }) } } as never)
    expect((await editTranslation(save)).ok).toBe(false)
    expect(invalidatePublishedPosts).not.toHaveBeenCalled()
  })

  it("rebuilds only after verified publication or withdrawal", async () => {
    vi.mocked(translationsEnabled).mockReturnValue(true)
    const profile = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      single: async () => ({ data: { is_admin: true } }),
    }
    vi.mocked(createClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "admin" } } }) },
      from: () => profile,
    } as never)
    vi.mocked(saveTranslationDraft).mockResolvedValue(draft)
    expect((await editTranslation(save)).ok).toBe(true)
    expect(invalidatePublishedPosts).not.toHaveBeenCalled()
    const version = { postId: source.id, locale: "en", expectedUpdatedAt: draft.updated_at } as const
    vi.mocked(publishTranslation)
      .mockRejectedValueOnce(new TranslationStorageError(409, "版本冲突", null))
      .mockResolvedValueOnce(draft)
    expect((await editTranslation({ ...version, type: "publish", sourceRevision: 2 })).ok).toBe(false)
    expect(invalidatePublishedPosts).not.toHaveBeenCalled()
    expect((await editTranslation({ ...version, type: "publish", sourceRevision: 2 })).ok).toBe(true)
    expect((await editTranslation({ ...version, type: "withdraw" })).ok).toBe(true)
    expect(withdrawTranslation).toHaveBeenCalledWith(expect.anything(), source.id, "en", draft.updated_at)
    expect(invalidatePublishedPosts).toHaveBeenCalledTimes(2)
    expect(invalidatePublishedPosts).toHaveBeenCalledWith(true)
  })
})
