import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MicrosoftTranslationError, translatePost } from "@/server/microsoft-translator"

vi.mock("server-only", () => ({}))

const input = { title: "标题", excerpt: null, content: "正文" }
const request = vi.fn<typeof fetch>()
const texts = (options?: RequestInit) => (JSON.parse(String(options?.body)) as { Text: string }[]).map(item => item.Text)

function translateWith(fn: (text: string) => string) {
  request.mockImplementation(async (url, init) => {
    const to = new URL(String(url)).searchParams.get("to")
    return Response.json(texts(init).map(text => ({ translations: [{ to, text: fn(text) }] })))
  })
}

beforeEach(() => {
  vi.stubEnv("AZURE_TRANSLATOR_KEY", "local-test-key")
  vi.stubEnv("AZURE_TRANSLATOR_REGION", "eastasia")
  vi.stubGlobal("fetch", request)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  request.mockReset()
})

describe("Microsoft Translator", () => {
  it("sends only prose and preserves Markdown, code, link targets and structural whitespace", async () => {
    const body = [
      "# 原文", "", "> 原文  ", "> 原文", "> 原文", "",
      "- [x] **原文** _原文_ ~~原文~~", "",
      "| 原文 | 原文 |", "| --- | --- |", "| 原文 | `code()` |", "",
      "![图片](https://example.org/img.jpg) [原文](https://example.org/read '标题')",
      "https://example.org/post <https://example.org/author> editor@example.org",
      "[原文][example] [example][]", "", "[example]: https://example.org/", "",
      "原文 <code>私密变量</code> 原文", "",
      "<pre><code>内部变量</code></pre>", "",
      "```ts", "const hidden = '保留';", "```", "",
      "    const indented = 42;", "",
    ].join("\r\n")
    translateWith(text => text === "原文" ? "Translation" : "unexpected")
    const result = await translatePost({ title: "原文", excerpt: "原文", content: body }, "en")
    expect(result).toEqual({ title: "Translation", excerpt: "Translation", content: body.replaceAll("原文", "Translation") })
    expect(request).toHaveBeenCalledOnce()
    const [url, options] = request.mock.calls[0]
    expect(String(url)).toBe("https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=zh-Hans&to=en")
    expect(options).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" })
    expect(options?.signal).toBeInstanceOf(AbortSignal)
    expect(new Headers(options?.headers).get("Ocp-Apim-Subscription-Key")).toBe("local-test-key")
    expect(new Headers(options?.headers).get("Ocp-Apim-Subscription-Region")).toBe("eastasia")
    expect(new Set(texts(options))).toEqual(new Set(["原文"]))
  })

  it("supports global resources, leaves URLs in metadata intact and escapes translated markup", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_REGION", "")
    translateWith(text => text === "正文" ? "<img src=x>\n[a](b)|*" : "テスト")
    const result = await translatePost({ ...input, excerpt: "链接 https://example.org/xx" }, "ja")
    expect(result).toEqual({
      title: "テスト", excerpt: "テスト https://example.org/xx",
      content: "\\<img src=x\\> \\[a\\](b)\\|\\*",
    })
    expect(new Headers(request.mock.calls[0][1]?.headers).has("Ocp-Apim-Subscription-Region")).toBe(false)
    expect(texts(request.mock.calls[0][1])).toEqual(["标题", "链接", "正文"])
  })

  it("batches large posts by element and character limits without splitting surrogate pairs", async () => {
    const content = "字".repeat(49_999) + "🌙月\n\n" + "字\n\n".repeat(1_001)
    translateWith(text => text)
    expect(await translatePost({ ...input, content }, "en")).toEqual({ ...input, excerpt: "", content })
    expect(request.mock.calls.length).toBeGreaterThan(2)
    for (const [, options] of request.mock.calls) {
      const batch = texts(options)
      expect(batch.length).toBeLessThanOrEqual(1000)
      expect(batch.join("").length).toBeLessThanOrEqual(50_000)
      expect(batch.every(text => text.isWellFormed())).toBe(true)
    }
  })

  it("stops on a later quota failure without returning a partial translation, leaking text or retrying", async () => {
    request.mockResolvedValueOnce(Response.json([{ translations: [{ to: "en", text: "Title" }] }]))
      .mockResolvedValueOnce(new Response("local-test-key 未公开的错误信息", { status: 429 }))
    await expect(translatePost({ ...input, content: "中".repeat(50_000) }, "en")).rejects.toMatchObject({
      status: 429, message: "微软翻译达到请求或额度限制。",
    })
    expect(request).toHaveBeenCalledTimes(2)
  })

  it.each([
    [],
    [{ translations: [{ to: "en", text: "title" }] }, { translations: [{ to: "ja", text: "body" }] }],
    [{ translations: [{ to: "en", text: "title" }] }, { translations: [{ to: "en", text: " " }] }],
  ].map(body => ({ body })))("rejects incomplete, incorrect or blank results ($#)", async ({ body }) => {
    request.mockResolvedValueOnce(Response.json(body))
    await expect(translatePost(input, "en")).rejects.toThrow(MicrosoftTranslationError)
    expect(request).toHaveBeenCalledOnce()
  })

  it("rejects oversized translations instead of silently truncating the result", async () => {
    translateWith(() => "a".repeat(201))
    await expect(translatePost(input, "en")).rejects.toThrow("译文超过长度限制")
  })

  it("does not pass through provider or network error details", async () => {
    request.mockRejectedValueOnce(new Error("request headers: local-test-key"))
    await expect(translatePost(input, "ja")).rejects.toThrow("无法连接微软翻译服务。")
    expect(request).toHaveBeenCalledOnce()
  })

  it("does not contact any provider when the key is missing", async () => {
    vi.stubEnv("AZURE_TRANSLATOR_KEY", "")
    await expect(translatePost(input, "ja")).rejects.toThrow("尚未配置微软翻译密钥。")
    expect(request).not.toHaveBeenCalled()
  })
})
