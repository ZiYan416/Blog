import { recordActivity } from "@/features/analytics/events"
import { readerUrl } from "@/lib/reader-url"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(request: Request) {
  if (process.env.READER_RECORD_VIEWS !== "true") return new Response(null, { status: 404 })
  const url = readerUrl("/")
  return recordActivity(request, url ? new URL(url).origin : null, async (page, keys, readDay) => {
    const { data, error } = await createAdminClient().rpc("record_reader_activity", {
      p_page: page, p_keys: keys, p_read_day: readDay,
    }).maybeSingle()
    if (error) throw new Error("阅读统计写入失败", { cause: error })
    return data
  })
}
