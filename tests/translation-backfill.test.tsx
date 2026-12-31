// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DashboardHeader } from "@/features/admin/components/dashboard-header"
import { backfillPost } from "@/features/admin/translation-backfill-action"
import { automaticTranslationsEnabled } from "@/features/translations/config"
import { createClient } from "@/lib/supabase/server"
import { autoPublishTranslations } from "@/server/auto-translations"

vi.mock("@/features/translations/config", () => ({ automaticTranslationsEnabled: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/server/auto-translations", () => ({ autoPublishTranslations: vi.fn() }))

const ids = [
  "ba071b50-e954-4c15-9ecd-4777967fa9b2",
  "fa071b50-e954-4c15-9ecd-4777967fa9b2",
  "ca071b50-e954-4c15-9ecd-4777967fa9b2",
]
const publish = vi.mocked(autoPublishTranslations)
const click = (name: string) => act(async () => { fireEvent.click(screen.getByText(name)) })
function dashboard(isAdmin = true) {
  return <DashboardHeader isAdmin={isAdmin} publishedPostIds={ids} />
}

beforeEach(() => {
  vi.mocked(automaticTranslationsEnabled).mockReturnValue(true)
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "author" } } }) },
    from: () => ({
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      single: async () => ({ data: { is_admin: true } }),
    }),
  } as never)
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe("old post translations", () => {
  it("enforces the feature flag, UUID and administrator guard on the server", async () => {
    const { rerender } = render(dashboard(false))
    expect(screen.queryByText("补译旧文")).toBeNull()
    vi.mocked(automaticTranslationsEnabled).mockReturnValue(false)
    rerender(dashboard())
    expect(screen.queryByText("补译旧文")).toBeNull()
    await expect(backfillPost(ids[0])).rejects.toThrow("未启用")
    vi.mocked(automaticTranslationsEnabled).mockReturnValue(true)
    await expect(backfillPost("invalid")).rejects.toThrow("编号无效")
    expect(createClient).not.toHaveBeenCalled()
    vi.mocked(createClient).mockResolvedValue({ auth: { getUser: async () => ({ data: { user: null } }) } } as never)
    await expect(backfillPost(ids[0])).rejects.toThrow("未授权")
    expect(publish).not.toHaveBeenCalled()
  })

  it("requires confirmation, translates serially and reports each published copy", async () => {
    const pending = Promise.withResolvers<{ published: number; errors: string[] }>()
    publish.mockReturnValueOnce(pending.promise).mockResolvedValue({ published: 1, errors: [] })
    render(dashboard())
    await click("补译旧文")
    expect(screen.getByRole("alertdialog").textContent).toContain("微软")
    await click("取消")
    expect(publish).not.toHaveBeenCalled()
    await click("补译旧文")
    await click("确认补译并发布")
    expect(screen.getByRole("status").textContent).toContain("第 1 / 3 篇")
    expect(publish).toHaveBeenCalledTimes(1)
    await act(async () => pending.resolve({ published: 2, errors: [] }))
    expect(screen.getByRole("status").textContent).toContain("本次已发布 4 份")
    expect(publish.mock.calls.map(([, id]) => id)).toEqual(ids)
  })

  it("stops on partial quota failure, reports successful translations, and can resume", async () => {
    publish.mockResolvedValueOnce({ published: 0, errors: [] })
      .mockResolvedValueOnce({ published: 1, errors: ["免费额度用尽"] })
      .mockResolvedValue({ published: 0, errors: [] })
    render(dashboard())
    await click("补译旧文")
    await click("确认补译并发布")
    expect((await screen.findByRole("alert")).textContent).toContain("免费额度用尽")
    expect(publish).toHaveBeenCalledTimes(2)
    await click("继续补译")
    expect(screen.getByRole("status").textContent).toContain("本次已发布 0 份")
    expect(publish).toHaveBeenCalledTimes(5)
  })
})
