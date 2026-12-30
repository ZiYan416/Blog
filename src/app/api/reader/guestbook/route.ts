import { readerUrl } from "@/lib/reader-url"
import { getComments, type Comment } from "@/server/repositories/comments"
import type { PublicMessage } from "@/features/sections/guestbook"

function publicMessage(comment: Comment): PublicMessage {
  return {
    id: comment.id,
    name: comment.profiles.display_name,
    content: comment.content,
    date: comment.created_at,
    replies: (comment.replies ?? []).map(publicMessage),
  }
}

export async function GET() {
  const reader = readerUrl("/")
  if (!reader || process.env.READER_SECTIONS_ENABLED !== "true") {
    return new Response(null, { status: 404 })
  }
  const comments = await getComments(null)
  return Response.json(comments.map(publicMessage), {
    headers: {
      "Access-Control-Allow-Origin": new URL(reader).origin,
      "Cache-Control": "no-store",
    },
  })
}
