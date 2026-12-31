import type { NextRequest } from "next/server"
import { writeArticle } from "../../write"

export async function PUT(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return writeArticle(request, {
    slug, version: request.headers.get("If-Match"), withdraw: request.nextUrl.searchParams.get("intent") === "withdraw",
  })
}
