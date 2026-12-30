import { postAutosaveRequestSchema } from "@/lib/validation"
import { commit, readStore } from "../../../../lib/store"

export function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const { autosaves } = readStore()
  const row = autosaves.find(item => query.has("postId") ? item.postId === query.get("postId")
    : query.has("draftId") ? item.draftId === query.get("draftId") : item.postId === null)
  return Response.json({ autosave: row ?? null })
}

export async function PUT(request: Request) {
  const result = postAutosaveRequestSchema.safeParse(await request.json())
  if (!result.success) return Response.json({ error: result.error.issues[0].message }, { status: 400 })
  const { draftId, postId, basePostUpdatedAt, expectedVersion, snapshot } = result.data
  const db = readStore()
  const row = db.autosaves.find(item => item.postId === postId)
  const post = db.posts.find(item => item.id === postId)
  if (postId && post?.updated_at !== basePostUpdatedAt) {
    return Response.json({ code: "POST_VERSION_CONFLICT", error: "原文已在其他页面更新。", autosave: row ?? null }, { status: 409 })
  }
  if ((row?.version ?? null) !== expectedVersion || (row && row.draftId !== draftId)) {
    return Response.json({ code: "AUTOSAVE_CONFLICT", error: "草稿已在其他页面更新。", autosave: row ?? null }, { status: 409 })
  }
  const autosave = {
    draftId, postId, basePostUpdatedAt, snapshot, version: (expectedVersion ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  }
  db.autosaves = [autosave, ...db.autosaves.filter(item => item.postId !== postId)]
  commit(db)
  return Response.json({ autosave })
}

export function DELETE(request: Request) {
  const query = new URL(request.url).searchParams
  const id = query.get("draftId")
  const version = Number(query.get("version"))
  if (!id || !Number.isSafeInteger(version) || version < 1) {
    return Response.json({ error: "请指定要清理的草稿版本。" }, { status: 400 })
  }
  const db = readStore()
  const row = db.autosaves.find(item => item.draftId === id && item.version === version)
  if (!row) return Response.json({ error: "草稿已更新或已删除，请重新打开文章。" }, { status: 409 })
  db.autosaves = db.autosaves.filter(item => item !== row)
  commit(db)
  return Response.json({ success: true })
}
