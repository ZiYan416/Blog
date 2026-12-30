import { NextResponse, type NextRequest } from "next/server"
import { studio, reader } from "./lib/origins"

// This standalone application never runs as a route of the authenticated site.
export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin")
  const { pathname } = request.nextUrl
  const view = request.method === "POST" && pathname === "/api/reader/activity"
  const guest = origin === reader && (pathname === "/api/reader/guestbook" || view)
  const read = request.method === "GET" || request.method === "HEAD"
  if (request.headers.get("host") !== new URL(studio).host ||
      (!guest && (origin ? origin !== studio : !read)) ||
      (!guest && request.headers.get("sec-fetch-site") === "cross-site" && !read)) {
    return new NextResponse("请求来源不受支持", { status: 403 })
  }
  const response = NextResponse.next()
  response.headers.set("Cache-Control", "no-store")
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("Content-Security-Policy", "img-src 'self' data: blob:; frame-src 'none'")
  response.headers.set("X-Robots-Tag", "noindex, nofollow")
  if (guest) {
    response.headers.set("Access-Control-Allow-Origin", reader)
    if (!view) response.headers.set("Access-Control-Allow-Credentials", "true")
  }
  return response
}
