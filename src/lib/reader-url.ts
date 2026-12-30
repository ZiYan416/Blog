export function readerUrl(path: string): string | null {
  const configured = process.env.NEXT_PUBLIC_READER_URL?.trim()
  const base = configured || (process.env.NODE_ENV === "production" ? null : "http://localhost:4321")
  if (!base) return null

  const origin = new URL(base)
  const link = new URL(path, origin)
  if (
    !["https:", "http:"].includes(origin.protocol) ||
    origin.username || origin.password || link.origin !== origin.origin
  ) {
    throw new Error("请检查新版博客域名和文章路径")
  }
  return link.href
}
