"use server"

import { z } from "zod"
import { automaticTranslationsEnabled } from "@/features/translations/config"
import { requireAdmin } from "@/lib/server-auth"
import { createClient } from "@/lib/supabase/server"
import { autoPublishTranslations } from "@/server/auto-translations"
import { invalidatePublishedPosts } from "@/server/cache"

async function backfillClient() {
  if (!automaticTranslationsEnabled()) throw new Error("未启用自动翻译。")
  const supabase = await createClient()
  await requireAdmin(supabase)
  return supabase
}

export async function backfillPost(postId: string) {
  if (!z.uuid().safeParse(postId).success) throw new Error("文章编号无效。")
  return autoPublishTranslations(await backfillClient(), postId)
}

export async function finishBackfill() {
  await backfillClient()
  return invalidatePublishedPosts(true)
}
