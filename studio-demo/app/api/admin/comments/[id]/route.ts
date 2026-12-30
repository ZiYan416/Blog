import { commit, readStore } from "../../../../../lib/store"

type Params = { params: Promise<{ id: string }> }
async function moderate(request: Request, { params }: Params) {
  const { id } = await params
  const db = readStore()
  const row = db.comments.find(item => item.id === id)
  if (!row) return Response.json({ error: "留言不存在" }, { status: 404 })
  if (request.method === "PATCH") row.approved = true
  else {
    const removed = new Set([id])
    for (const item of [...db.comments].reverse()) {
      if (item.parent_id && removed.has(item.parent_id)) removed.add(item.id)
    }
    db.comments = db.comments.filter(item => !removed.has(item.id))
  }
  commit(db)
  return Response.json({ success: true })
}
export { moderate as PATCH, moderate as DELETE }
