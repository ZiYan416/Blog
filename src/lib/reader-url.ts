export function readerOrigin(value: string): string {
  const url = new URL(value)
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)
  if ((url.protocol !== "https:" && !local) || url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash) {
    throw new Error("阅读站和经典版需使用 HTTPS 源地址或本地调试地址")
  }
  return url.origin
}

// An Astro dev server alone cannot serve the Next.js dashboard.
export function studioHref(path: string): string {
  const url = readerUrl(path)
  return url?.startsWith("https://") ? url : path
}

export function readerUrl(path: string): string | null {
  const configured = process.env.NEXT_PUBLIC_READER_URL?.trim()
  const base = configured || (process.env.NODE_ENV === "production" ? null : "http://localhost:4321")
  if (!base) return null

  const origin = readerOrigin(base)
  const link = new URL(path, origin)
  if (link.origin !== origin || link.username || link.password) {
    throw new Error("请检查新版博客域名和文章路径")
  }
  return link.href
}
