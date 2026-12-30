import { NextResponse, type NextRequest } from "next/server"
import { accounts, guestAccount, visitorId } from "../../../../lib/accounts"
import { randomUUID } from "node:crypto"
import { guestbookDraft, type PublicMessage } from "@/features/sections/guestbook"
import { commit, readStore, type DemoStore } from "../../../../lib/store"

function thread(db: DemoStore, request: Request) {
  const post = new URL(request.url).searchParams.get("post")
  return post === null ? null : db.posts.find(item => item.published && String(item.public_id) === post)?.id
}

export function GET(request: Request) {
  const db = readStore()
  const post = thread(db, request)
  if (post === undefined) return Response.json({ error: "文章不存在" }, { status: 404 })
  const names = new Map(accounts(db).map(user => [user.id, user.display_name]))
  const rows = db.comments.filter(message => message.post_id === post && message.approved)
  function replies(parentId: string | null): PublicMessage[] {
    return rows.filter(item => item.parent_id === parentId).map(item => ({
      id: item.id, name: names.get(visitorId(item)) ?? null, date: item.created_at, content: item.content, replies: replies(item.id),
    }))
  }
  return Response.json(replies(null))
}

export async function POST(request: NextRequest) {
  const parsed = guestbookDraft.safeParse(await request.json())
  if (!parsed.success) return Response.json({ error: "留言内容无效" }, { status: 400 })
  const db = readStore()
  const post = thread(db, request)
  const { content, parentId } = parsed.data
  if (post === undefined || (parentId && !db.comments.some(item => item.id === parentId && item.post_id === post && item.approved))) {
    return Response.json({ error: "文章或原留言已不可见。" }, { status: 409 })
  }
  const created = new Date().toISOString()
  const guest = guestAccount(db, request.cookies.get("reader-visitor")?.value, created)
  db.comments.unshift({
    id: randomUUID(), user_id: guest.id, post_id: post, parent_id: parentId, content, approved: false, created_at: created,
  })
  commit(db)
  const response = NextResponse.json({ approved: false }, { status: 201 })
  response.cookies.set("reader-visitor", guest.id, {
    httpOnly: true, sameSite: "strict", path: "/api/reader/guestbook", maxAge: 60 * 60 * 24 * 365,
  })
  return response
}
