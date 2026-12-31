import { describe, expect, it } from "vitest"
import { planPostWrite, prepareArticle, type EditablePost } from "@/features/posts/publication"
import { compareArticle } from "@/features/posts/review"
import { readingMinutes, readingText, titleSegments } from "@/features/posts/reading"
import { profileUpdate } from "@/features/studio/account"

const published: EditablePost = {
  id: "post", public_id: 100024, published: true,
  created_at: "2026-11-06T10:00:00Z", updated_at: "2026-12-08T10:00:00Z",
  snapshot: { title: "原题", slug: "original", content: "正文\n第一版", coverImage: "", tags: ["观察", "开发"] },
}

describe("article review", () => {
  it("reviews the manual search description and sends null to resume automatic extraction", () => {
    const manual = prepareArticle({ ...published.snapshot, excerpt: "  作者的摘要  " }, [])
    const edited = { ...published, snapshot: manual }
    expect(planPostWrite(published, "publish", manual)).toMatchObject({ payload: { excerpt: "作者的摘要" } })
    const automatic = { ...manual, excerpt: "" }
    expect(planPostWrite(edited, "draft", automatic)).toMatchObject({ kind: "revision", snapshot: { excerpt: "" } })
    expect(compareArticle(manual, automatic)).toMatchObject({ fields: [["搜索摘要", "作者的摘要", "自动提取"]], bodyChanged: false })
    expect(planPostWrite(edited, "publish", automatic)).toMatchObject({ payload: { excerpt: null } })
  })

  it("uses the reviewed content and the correct base version, even if editor values change", () => {
    const form = { ...published.snapshot, title: " 新题 ", slug: " new-slug ", content: "正文\n第二版 ", tags: ["新标签"] }
    const reviewed = prepareArticle(form, [])
    form.tags.push("临时标签")
    form.content = "没有交给作者审核的第三版"
    const plan = planPostWrite(published, "publish", reviewed)
    expect(plan).toMatchObject({
      endpoint: "/api/posts/original/update", method: "PUT",
      headers: { "If-Match": '"post:2026-12-08T10:00:00Z"' },
      payload: { title: "新题", slug: "new-slug", tags: ["新标签"], content: "正文\n第二版", published: true },
    })
    const difference = compareArticle(published.snapshot, reviewed)
    expect(difference.fields.map(([label]) => label)).toEqual(["标题", "标签", "链接别名"])
    expect(difference.lines).toEqual(expect.arrayContaining([
      expect.objectContaining({ removed: true, value: "第一版" }),
      expect.objectContaining({ added: true, value: "第二版" }),
    ]))
  })

  it("distinguishes a change of cover from an incidental reordering of tags", () => {
    const changed = { ...published.snapshot, coverImage: "https://example.com/a.jpg", tags: ["开发", "观察"] }
    expect(compareArticle(published.snapshot, changed)).toMatchObject({
      fields: [], bodyChanged: false, coverChanged: true,
    })
    expect(planPostWrite(published, "draft", changed).kind).toBe("revision")
    expect(planPostWrite(published, "withdraw", changed)).toMatchObject({
      endpoint: "/api/posts/original/update?intent=withdraw", payload: { published: false },
    })
    expect(() => planPostWrite(undefined, "withdraw", changed)).toThrow()
  })

  it("ignores only boundary whitespace and line endings in the published body", () => {
    const old = { ...published.snapshot, content: "第一行\r\n    代码块\r\n" }
    const normalized = { ...old, content: "第一行\n    代码块" }
    expect(compareArticle(old, normalized).bodyChanged).toBe(false)
    expect(compareArticle(old, { ...normalized, content: "第一行\n代码块" }).bodyChanged).toBe(true)
  })

  it("measures visible markdown text and separates only a final subtitle", () => {
    expect(titleSegments("开发（上）与测试（真机）")).toEqual(["开发（上）与测试", "（真机）"])
    const text = readingText("[正文](https://example.org/" + "x".repeat(1200) + ")<script>danger</script>")
    expect(text).toBe("正文")
    expect(readingMinutes(text)).toBe(1)
    expect(readingMinutes("词".repeat(840))).toBe(2)
    expect(readingMinutes(Array(440).fill("day").join(" "), "en")).toBe(2)
  })
})

describe("profile editing", () => {
  const profile = { display_name: " 作者 ", bio: "", avatar_url: "", website: "https://suzijay.com", updated_at: null }

  it("keeps profile edits separate from sensitive administrative actions", () => {
    expect(profileUpdate.parse(profile)).toMatchObject({ display_name: "作者", website: "https://suzijay.com/" })
    for (const disallowed of [{ is_admin: true }, { email: "user@example.org" }, { website: "javascript:alert(1)" }]) {
      expect(profileUpdate.safeParse({ ...profile, ...disallowed }).success).toBe(false)
    }
  })

  it("rejects private file paths in public profile changes", () => {
    expect(profileUpdate.safeParse({ ...profile, avatar_url: "/media/" + "b".repeat(32) + ".webp" }).success).toBe(false)
  })
})
