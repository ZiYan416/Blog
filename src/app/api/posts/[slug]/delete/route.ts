import { NextResponse } from "next/server"
import { AccessError } from "@/lib/server-auth"
import { articleWriter } from "@/server/publication/articles"

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    const writer = await articleWriter()
    const result = await writer.remove(slug)
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    }
    throw error
  }
}
