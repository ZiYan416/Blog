"use server"

import { revalidatePath } from "next/cache"
import { AccessError, requireAdmin } from "@/lib/server-auth"
import { createClient } from "@/lib/supabase/server"
import { invalidatePublishedPosts } from "@/server/cache"
import {
  publishTranslation,
  saveTranslationDraft,
  TranslationStorageError,
  withdrawTranslation,
} from "@/server/translations"
import { translationsEnabled } from "./config"
import { translationCommand, type TranslationCommand, type TranslationResult } from "./model"

export async function editTranslation(input: TranslationCommand): Promise<TranslationResult> {
  if (!translationsEnabled()) return { ok: false, error: "尚未启用译文管理。" }
  const parsed = translationCommand.safeParse(input)
  if (!parsed.success) return { ok: false, error: "译文内容或版本信息无效，请检查后重试。" }

  const supabase = await createClient()
  const command = parsed.data
  const { type, postId, locale, expectedUpdatedAt } = command
  const path = `/admin/posts/${postId}/translations`
  try {
    await requireAdmin(supabase)
    if (type === "save") {
      const translation = await saveTranslationDraft(supabase, {
        post_id: postId,
        locale,
        source_revision: command.sourceRevision,
        title: command.title,
        excerpt: command.excerpt,
        content: command.content,
      }, expectedUpdatedAt)
      revalidatePath(path)
      return { ok: true, type, translation }
    }

    if (type === "publish") {
      const translation = await publishTranslation(
        supabase, postId, locale, command.sourceRevision, expectedUpdatedAt
      )
      revalidatePath(path)
      return { ok: true, type, translation, readerBuild: await invalidatePublishedPosts(true) }
    }

    await withdrawTranslation(supabase, postId, locale, expectedUpdatedAt)
    revalidatePath(path)
    return { ok: true, type, readerBuild: await invalidatePublishedPosts(true) }
  } catch (error) {
    if (error instanceof TranslationStorageError || error instanceof AccessError) {
      return { ok: false, error: error.message }
    }
    throw error
  }
}
