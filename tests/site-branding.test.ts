import { afterEach, describe, expect, it, vi } from "vitest"
import { metadata as privacyMetadata } from "@/app/privacy/page"
import { siteConfig } from "@/lib/site-config"

describe("site branding", () => {
  it("uses Jay's Blog as the default public site name", () => {
    expect(siteConfig.name).toBe("Jay's Blog")
  })

  it("lets the root metadata template append the site name once", () => {
    expect(privacyMetadata.title).toBe("隐私政策")
  })
})

describe("classic site address", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([
    ["https://classic.suzijay.com/", "https://classic.suzijay.com"],
    ["", "https://lunalbl.com"],
  ])("uses the configured origin %s for metadata and robots", async (classic, expected) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://lunalbl.com")
    vi.stubEnv("READER_CLASSIC_ORIGIN", classic)
    vi.resetModules()
    const { siteConfig, absoluteSiteUrl } = await import("@/lib/site-config")
    const { default: robots } = await import("@/app/robots")
    expect(siteConfig.url.origin).toBe(expected)
    expect(absoluteSiteUrl("/post/100024")).toBe(expected + "/post/100024")
    expect(robots().sitemap).toBe(expected + "/sitemap.xml")
  })
})
