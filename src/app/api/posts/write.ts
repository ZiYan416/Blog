import { NextResponse } from "next/server"
import { AccessError } from "@/lib/server-auth"
import { articleWriter, type ArticleTarget } from "@/server/publication/articles"

export async function writeArticle(request: Request, target?: ArticleTarget) {
  try {
    const writer = await articleWriter()
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "请求体必须是有效的 JSON" }, { status: 400 })
    }
    const result = await writer.save(body, target)
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    }
    throw error
  }
}
