import { z } from "zod"
import { planPostWrite } from "@/features/posts/publication"
import { postPayloadSchema } from "@/lib/validation"
import { isOutdated, loadReview, reviewId, SubmissionError } from "../../../lib/reviews"
import { commit, readStore } from "../../../lib/store"
import { writeLocalPost } from "../../../lib/write-post"

const decision = z.strictObject({ id: reviewId, action: z.enum(["publish", "return"]) })
const error = (message: string, status = 409) => Response.json({ error: message }, { status })

// The browser sends only the fingerprint of the previewed submission, never replacement content.
export async function POST(request: Request) {
  const parsed = decision.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return error("无效的审核操作。", 400)
  const { id, action } = parsed.data
  const db = readStore()
  if (db.reviewOutcomes?.[id]) return error("这份稿件已处理，请刷新列表。")
  try {
    const item = loadReview(id)
    if (!item) return error("找不到这份稿件。", 404)
    if (action === "return") {
      const outcomes = db.reviewOutcomes ??= {}
      outcomes[id] = { status: "returned", at: new Date().toISOString() }
      commit(db)
      return Response.json({ returned: true })
    }
    if (isOutdated(db, item)) return error("原文已更新或撤下，请退回并根据最新公开版本重新提交。")
    const old = item.original && db.posts.find(post => post.id === item.original?.id)
    const plan = planPostWrite(item.original, "publish", item.draft)
    if (plan.kind !== "write") throw new Error("稿件无法进入发布流程。")
    const input = postPayloadSchema.safeParse(plan.payload)
    if (!input.success) return error(input.error.issues[0].message, 400)
    return writeLocalPost(db, old, input.data, id)
  } catch (cause) {
    if (cause instanceof SubmissionError) return error(cause.message)
    throw cause
  }
}
