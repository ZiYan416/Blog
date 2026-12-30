import { beforeEach, afterEach, describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { POST } from "@/app/api/reader/activity/route"
import InteractionPage from "@/app/interact/[publicId]/page"
import { createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/public"
import { getComments } from "@/server/repositories/comments"
import { getPublicProfile } from "@/server/repositories/profiles"

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not found") } }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/server/repositories/comments", () => ({ getComments: vi.fn() }))
vi.mock("@/server/repositories/profiles", () => ({ getPublicProfile: vi.fn() }))
vi.mock("@/features/posts/components/comment-section", () => ({
  CommentSection: ({ postId }: { postId: string }) => <div>{postId}</div>,
}))
vi.mock("@/features/posts/components/post-share-modal", () => ({
  PostShareModal: ({ post }: { post: { url: string } }) => <div>{post.url}</div>,
}))
vi.mock("@/features/posts/components/post-tip-button", () => ({
  PostTipCodes: ({ wechatQr }: { wechatQr: string }) => <div>{wechatQr}</div>,
}))

const reader = "https://blog.example.com"
const post = { public_id: 100024, id: "article", slug: "article-slug", author_id: "author" }
const params = Promise.resolve({ publicId: "100024" })
const view = (origin: string) => POST(
  new Request("https://classic.example.com/api/reader/activity", {
    method: "POST", headers: { origin }, body: JSON.stringify({ event: "read", page: "/post/100024" }),
  }),
)
const panel = (name: string) => InteractionPage({
  params, searchParams: Promise.resolve({ panel: name }),
})

describe("public reader interactions", () => {
  const rpc = vi.fn()
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() }
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_READER_URL", reader)
    vi.stubEnv("READER_RECORD_VIEWS", "true")
    rpc.mockReturnValue(query)
    vi.mocked(createAdminClient).mockReturnValue({ rpc } as never)
    query.select.mockReturnValue(query)
    query.eq.mockReturnValue(query)
    query.maybeSingle.mockResolvedValue({ data: post, error: null })
    vi.mocked(createPublicClient).mockReturnValue({ from: () => query } as never)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it("uses the article number and approved comments without sending profile data", async () => {
    vi.mocked(getComments).mockResolvedValue([])
    expect(renderToStaticMarkup(await panel("comments"))).toContain("article")
    expect(query.eq).toHaveBeenCalledWith("published", true)
    expect(query.eq).toHaveBeenCalledWith("public_id", 100024)
    expect(getComments).toHaveBeenCalledWith(post.id)
    expect(getPublicProfile).not.toHaveBeenCalled()
  })

  it("uses the reader URL for share cards and respects the author's tipping preference", async () => {
    vi.mocked(getPublicProfile).mockResolvedValue({ enable_tipping: false, wechat_qr: "private-qr" } as never)
    expect(renderToStaticMarkup(await panel("share"))).toContain(reader + "/post/100024")
    expect(renderToStaticMarkup(await panel("tip"))).not.toContain("private-qr")
  })

  it("does not query a hidden post's interactions or increment its view count", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null })
    await expect(panel("comments")).rejects.toThrow("not found")
    expect((await view(reader)).status).toBe(404)
    expect(getComments).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith("record_reader_activity", expect.objectContaining({ p_page: "/post/100024" }))
  })

  it("rejects unsupported panels and foreign view origins before querying the database", async () => {
    await expect(panel("admin")).rejects.toThrow("not found")
    expect((await view(reader + ".invalid")).status).toBe(403)
    expect(createPublicClient).not.toHaveBeenCalled()
    expect(createAdminClient).not.toHaveBeenCalled()
  })

  it("keeps the counter closed when only the reading site URL is configured", async () => {
    vi.stubEnv("READER_RECORD_VIEWS", "false")
    expect((await view(reader)).status).toBe(404)
    expect(createAdminClient).not.toHaveBeenCalled()
  })

  it("uses an atomic RPC for the public article number and surfaces failures", async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: { total: 7, day: "2026-12-30" }, error: null })
    const response = await view(reader)
    expect(response.headers.get("access-control-allow-origin")).toBe(reader)
    expect(await response.json()).toEqual({ total: 7, day: "2026-12-30" })
    expect(rpc).toHaveBeenCalledWith("record_reader_activity", {
      p_page: "/post/100024", p_keys: ["reads"], p_read_day: null,
    })
    query.maybeSingle.mockResolvedValueOnce({ error: new Error("database unavailable") })
    await expect(view(reader)).rejects.toThrow("阅读统计写入失败")
  })
})
