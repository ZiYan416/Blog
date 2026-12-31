import { writeConflict } from "@/features/posts/publication"
import { postPayloadSchema } from "@/lib/validation"
import { readStore } from "../../../../lib/store"
import { writeLocalPost } from "../../../../lib/write-post"

type Params = { params: Promise<{ path: string[] }> }
function problem(error: string, status = 400) { return Response.json({ error }, { status }) }

async function write(request: Request, { params }: Params) {
  const { path } = await params
  const create = request.method === "POST"
  if (create ? path.length !== 1 || path[0] !== "create" : path.length !== 2 || path[1] !== "update") {
    return problem("无效的文章操作。", 404)
  }
  const result = postPayloadSchema.safeParse(await request.json())
  if (!result.success) return problem(result.error.issues[0].message)
  const input = result.data
  const db = readStore()
  const old = create ? undefined : db.posts.find(item => item.snapshot.slug === path[0])
  if (!create && !old) return problem("文章不存在。", 404)
  if (old) {
    const conflict = writeConflict(
      { id: old.id, updated_at: old.updated_at, published: !!old.published },
      request.headers.get("If-Match"), input.published, new URL(request.url).searchParams.get("intent") === "withdraw"
    )
    if (conflict) return problem(conflict.error, conflict.status)
  }
  return writeLocalPost(db, old, input)
}

export { write as POST, write as PUT }
