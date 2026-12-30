import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const oldHost = "https://img.lunalbl.com"
const newHost = "https://img.suzijay.com"
const file = "/file/blog/2026/12/100024/shot.png"

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_IMGBED_ORIGIN", newHost + "/")
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("switching an existing image bed to a new domain", () => {
  it("remaps only old managed file paths and leaves query strings intact", async () => {
    const { resolveImgBedUrl, canUseNextImageOptimizer } = await import("@/lib/image-hosts")
    expect(resolveImgBedUrl(oldHost + file + "?w=420#preview")).toBe(newHost + file + "?w=420#preview")
    expect(resolveImgBedUrl(oldHost + "/blog/a.png")).toBe(newHost + "/blog/a.png")
    expect(canUseNextImageOptimizer(resolveImgBedUrl(oldHost + file))).toBe(true)
    expect(canUseNextImageOptimizer(oldHost + file)).toBe(false)
    for (const value of [
      oldHost + "/api/manage",
      oldHost + ".example" + file,
      oldHost + ":8443" + file,
      "https://user@img.lunalbl.com" + file,
      "https://external.example" + file,
      "/relative/photo.png",
    ]) {
      expect(resolveImgBedUrl(value)).toBe(value)
    }
  })

  it("counts new and historical references as one asset before cleanup", async () => {
    const { extractManagedImageAssets } = await import("@/features/posts/image-assets")
    const assets = extractManagedImageAssets(`![photo](${oldHost}${file})`, newHost + file)
    expect(assets).toEqual([
      { provider: "imgbed", fileId: "blog/2026/12/100024/shot.png", url: newHost + file },
    ])
  })

  it("uses the configured upload host and normalizes a legacy public URL in the response", async () => {
    const { storeBlogImage } = await import("@/server/image-storage")
    const image = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "shot.png", {
      type: "image/png",
    })
    const send = vi.fn().mockResolvedValue(Response.json([{ publicUrl: oldHost + file, src: file }]))
    vi.stubGlobal("fetch", send)
    vi.stubEnv("IMGBED_API_TOKEN", "test-only")
    const uploaded = await storeBlogImage({} as never, image, { articlePublicId: 100024 })
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0]).toMatchObject({ origin: newHost, pathname: "/upload" })
    expect(uploaded).toMatchObject({ provider: "imgbed", url: newHost + file, src: newHost + file })
  })

  it.each(["http://img.suzijay.com", "https://*.suzijay.com", "https://img.suzijay.com/dir", "https://user@img.suzijay.com", "https://example.com"])(
    "rejects invalid deployment origins (%s)",
    async (origin) => {
      vi.stubEnv("NEXT_PUBLIC_IMGBED_ORIGIN", origin)
      await expect(import("@/lib/image-hosts")).rejects.toThrow("NEXT_PUBLIC_IMGBED_ORIGIN")
    }
  )
})
