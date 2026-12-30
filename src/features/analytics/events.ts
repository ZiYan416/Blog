import { z } from "zod"

export const pages = {
  "/": "首页", "/post/": "全部文章", "/archive/": "历史归档", "/tag/": "标签", "/search/": "搜索",
  "/notes/": "碎片", "/gallery/": "相册", "/friends/": "友人", "/guestbook/": "留言簿", "/404/": "404",
} as const

const article = z.string().regex(/^\/post\/[1-9]\d{5,9}$/).refine(value => Number(value.slice(6)) <= 2147483647)
const page = z.union([z.enum(Object.keys(pages)), article, z.string().max(125).regex(/^\/tag\/[a-z0-9]+(?:-[a-z0-9]+)*$/)])
const event = z.discriminatedUnion("event", [
  z.strictObject({
    event: z.literal("page"), page, read: z.boolean(),
    source: z.enum(["direct", "internal", "search", "social", "github", "other"]),
    device: z.enum(["phone", "tablet", "desktop"]), language: z.enum(["zh", "en", "ja"]),
  }),
  z.strictObject({ event: z.literal("read"), page: article }),
  z.strictObject({ event: z.literal("finish"), page: article, day: z.iso.date() }),
  z.strictObject({ event: z.literal("search"), page: z.literal("/search/"), empty: z.boolean() }),
  z.strictObject({ event: z.literal("project"), page, project: z.enum(["home", "images", "status"]) }),
]).refine(value => value.event !== "page" || !value.read || article.safeParse(value.page).success)

export type ReaderEvent = z.infer<typeof event>
export type ActivityResult = { total: number | null; day: string }

export function increments(value: ReaderEvent) {
  switch (value.event) {
    case "page":
      return ["pages", "source." + value.source, "device." + value.device, "lang." + value.language,
        ...(value.read ? ["reads"] : [])]
    case "search": return value.empty ? ["searches", "empty"] : ["searches"]
    case "project": return ["project." + value.project]
    case "read": return ["reads"]
    case "finish": return ["finishes"]
  }
}

// Only the fixed categories above may enter storage. No request headers, URLs or free text.
export async function recordActivity(request: Request, origin: string | null,
  record: (page: string, keys: string[], readDay: string | null) => ActivityResult | null | Promise<ActivityResult | null>) {
  if (!origin || request.headers.get("origin") !== origin) return new Response(null, { status: 403 })
  const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store", Vary: "Origin" }
  if (Number(request.headers.get("content-length")) > 512) return new Response(null, { status: 413, headers })
  const body = await request.text()
  if (body.length > 512) return new Response(null, { status: 413, headers })
  let input: unknown
  try {
    input = JSON.parse(body)
  } catch {
    return new Response(null, { status: 400, headers })
  }
  const parsed = event.safeParse(input)
  if (!parsed.success) return new Response(null, { status: 400, headers })
  const value = parsed.data
  const result = await record(value.page, increments(value), value.event === "finish" ? value.day : null)
  if (!result) return new Response(null, { status: 404, headers })
  return Response.json(result, { headers })
}
