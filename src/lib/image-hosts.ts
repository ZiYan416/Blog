export const LEGACY_IMGBED_ORIGIN = "https://img.lunalbl.com"
const NEW_IMGBED_ORIGIN = "https://img.suzijay.com"

function configuredImgBedOrigin() {
  const value = process.env.NEXT_PUBLIC_IMGBED_ORIGIN?.trim()
  if (!value) return LEGACY_IMGBED_ORIGIN
  // Also used by Next remotePatterns and authenticated server-side uploads.
  const origin = value.toLowerCase().replace(/\/$/, "")
  if (origin !== NEW_IMGBED_ORIGIN && origin !== LEGACY_IMGBED_ORIGIN) {
    throw new Error("NEXT_PUBLIC_IMGBED_ORIGIN 必须使用已知图床域名和 HTTPS")
  }
  return origin
}

export const IMGBED_ORIGIN = configuredImgBedOrigin()
export const IMGBED_HOSTNAME = new URL(IMGBED_ORIGIN).hostname

/** Both domains must serve the same files before switching origins. */
export function resolveImgBedUrl(value: string): string {
  if (IMGBED_ORIGIN === LEGACY_IMGBED_ORIGIN || !/^https:\/\//i.test(value)) return value

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return value
  }
  if (url.origin !== LEGACY_IMGBED_ORIGIN || url.username || url.password) return value
  if (!url.pathname.startsWith("/blog/") && !url.pathname.startsWith("/file/")) return value
  url.hostname = IMGBED_HOSTNAME
  return url.href
}

const SUPABASE_PUBLIC_IMAGE_PREFIX = "/storage/v1/object/public/"
const BING_IMAGE_PATH = /^\/th\/id\//i

export function isReaderImage(url: URL, storageOrigin: string) {
  return (url.origin === storageOrigin && url.pathname.startsWith(SUPABASE_PUBLIC_IMAGE_PREFIX + "blog-images/"))
    || (url.origin === IMGBED_ORIGIN && /^\/(?:file|blog)\//.test(url.pathname))
}

export function getSupabaseHostname() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "").hostname
  } catch {
    return ""
  }
}

export function canUseNextImageOptimizer(src: string) {
  if (src.startsWith("/")) return true

  try {
    const url = new URL(src)
    if (url.protocol !== "https:" || url.username || url.password) return false

    const supabaseHostname = getSupabaseHostname()
    if (
      supabaseHostname &&
      url.hostname === supabaseHostname &&
      url.pathname.startsWith(SUPABASE_PUBLIC_IMAGE_PREFIX)
    ) {
      return true
    }

    return (
      url.origin === IMGBED_ORIGIN ||
      url.hostname === "avatars.githubusercontent.com" ||
      (url.hostname.endsWith(".bing.net") && BING_IMAGE_PATH.test(url.pathname))
    )
  } catch {
    return false
  }
}
