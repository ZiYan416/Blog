import { readPage } from "@/server/publication/reader"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path")
  if (!path?.startsWith("/") || path.length > 512 || /[?#\\\u0000-\u001f]/.test(path) || path.includes("//")) {
    return new Response(null, { status: 400 })
  }
  try {
    const response = await readPage(path)
    const headers = new Headers(response.headers)
    if (!headers.has("cache-control")) headers.set("cache-control", "no-store")
    return new Response(response.body, { status: response.status, headers })
  } catch (cause) {
    console.error("读取公开内容失败", cause)
    return new Response("暂时无法读取内容，请稍后刷新。", {
      status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "10" },
    })
  }
}
