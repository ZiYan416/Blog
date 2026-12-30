import "server-only"

import { after } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/db/database.types"
import { automaticTranslationsEnabled } from "@/features/translations/config"
import { MicrosoftTranslationError, translatePost } from "./microsoft-translator"
import { requestReaderBuild } from "./reader-build"
import { getTranslationState, publishMachineTranslation, TranslationStorageError } from "./translations"

type Client = SupabaseClient<Database>

// Called with the signed-in admin's client, never with a service-role key or a browser-supplied body.
export async function autoPublishTranslations(client: Client, postId: string) {
  const result = { published: 0, errors: [] as string[] }
  if (!automaticTranslationsEnabled()) return result
  const state = await getTranslationState(client, postId)
  if (!state?.source.published) return result
  const { source, published } = state

  for (const locale of ["en", "ja"] as const) {
    const previous = published.find(row => row.locale === locale)
    // Preserve even an outdated human translation so the author can update it.
    if (previous && (!previous.is_machine || previous.source_revision === source.translation_revision)) continue
    try {
      const copy = await translatePost(source, locale)
      await publishMachineTranslation(client, {
        ...copy, post_id: postId, locale, source_revision: source.translation_revision,
      }, previous?.updated_at ?? null)
      result.published++
    } catch (error) {
      if (!(error instanceof MicrosoftTranslationError || error instanceof TranslationStorageError)) throw error
      result.errors.push((locale === "en" ? "英文" : "日文") + "翻译失败。" + error.message)
      if (error instanceof TranslationStorageError || [401, 403, 429].includes(error.status ?? 0)) break
    }
  }
  return result
}

export function schedulePostTranslations(client: Client, postId: string) {
  if (!automaticTranslationsEnabled()) return
  // Keep the original post's response and its deployment independent of Azure availability.
  after(async () => {
    const { published, errors } = await autoPublishTranslations(client, postId)
    if (errors.length) console.error("文章自动翻译未完成", postId, errors)
    if (!published) return
    const build = await requestReaderBuild()
    if (build?.status === "failed") console.error("译文重建请求失败", postId, build.reason)
  })
}
