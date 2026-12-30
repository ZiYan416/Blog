import "server-only"

import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"
import type { Database } from "@/db/database.types"

const translation = z.object({
  post_id: z.uuid(),
  locale: z.enum(["en", "ja"]),
  source_revision: z.int().positive(),
  title: z.string(),
  excerpt: z.string(),
  content: z.string(),
  updated_at: z.iso.datetime({ offset: true }),
  is_machine: z.boolean().optional(),
})

const source = z.object({
  id: z.uuid(),
  public_id: z.int().positive(),
  slug: z.string(),
  title: z.string(),
  content: z.string().nullable(),
  excerpt: z.string().nullable(),
  published: z.boolean(),
  translation_revision: z.int().positive(),
})

const state = source.extend({
  post_translation_drafts: translation.array(),
  post_translations: translation.required({ is_machine: true }).array(),
})

export type Translation = z.infer<typeof translation>
export type TranslationLocale = Translation["locale"]
export type TranslationSource = z.infer<typeof source>

type Client = SupabaseClient<Database>
type Version = { p_post_id: string; p_locale: TranslationLocale; p_expected_updated_at: string }
type Copy = Omit<Translation, "updated_at" | "is_machine">
type WriteCopy = { Args: ReturnType<typeof copyArgs>; Returns: Translation }
type TranslationFunctions = {
  save_post_translation_draft: WriteCopy
  publish_machine_translation: WriteCopy
  publish_post_translation: { Args: Version & { p_source_revision: number }; Returns: Translation }
  withdraw_post_translation: { Args: Version; Returns: undefined }
}

// The generated database types still describe the pre-migration schema.
function translationClient(client: Client) {
  type Migrated = Database & { public: { Functions: TranslationFunctions } }
  return client as Client & Pick<SupabaseClient<Migrated>, "rpc">
}

export class TranslationStorageError extends Error {
  constructor(
    public readonly status: 403 | 404 | 409 | 422 | 500 | 503,
    message: string,
    cause: unknown,
  ) {
    super(message, { cause })
    this.name = "TranslationStorageError"
  }
}

function storageFailure(error: PostgrestError): never {
  switch (error.code) {
    case "42501":
      throw new TranslationStorageError(403, "需要管理员权限。", error)
    case "P0002":
      throw new TranslationStorageError(404, "原文不存在。", error)
    case "PT409":
      throw new TranslationStorageError(409, "原文或译文已变更，请刷新页面并核对最新内容。", error)
    case "PT422":
      throw new TranslationStorageError(422, "发布前请填写译文标题和正文。", error)
    case "23514":
    case "23502":
      throw new TranslationStorageError(422, "译文语言、内容或长度不符合要求。", error)
    case "42703":
    case "42P01":
    case "PGRST200":
    case "PGRST202":
    case "PGRST204":
    case "PGRST205":
      throw new TranslationStorageError(503, "译文存储尚未就绪，请核对数据库迁移和 API 架构缓存。", error)
    default:
      throw new TranslationStorageError(500, "译文存储请求失败，请核对服务器日志。", error)
  }
}

const fields = "post_id,locale,source_revision,title,excerpt,content,updated_at"

export async function getTranslationState(client: Client, postId: string) {
  // One embedded query keeps the editor, draft and published versions in a single snapshot.
  const { data, error } = await client
    .from("posts")
    .select(`id,public_id,slug,title,content,excerpt,published,translation_revision,
      post_translation_drafts(${fields}),post_translations(${fields},is_machine)`)
    .eq("id", postId)
    .maybeSingle()
  if (error) storageFailure(error)
  if (!data) return null
  const result = state.safeParse(data)
  if (!result.success) throw new TranslationStorageError(500, "原文或译文数据格式有误。", result.error)
  const { post_translation_drafts: drafts, post_translations: published, ...source } = result.data
  return { source, drafts, published }
}

function savedTranslation({ data, error }: { data: unknown; error: PostgrestError | null }, isMachine?: boolean) {
  if (error) storageFailure(error)
  const result = translation.safeParse(data)
  if (!result.success || result.data.is_machine !== isMachine) {
    throw new TranslationStorageError(500, "无法确认保存结果，请刷新后核对译文。", result.error)
  }
  return result.data
}

function copyArgs(copy: Copy, expectedUpdatedAt: string | null) {
  return {
    p_post_id: copy.post_id,
    p_locale: copy.locale,
    p_source_revision: copy.source_revision,
    p_title: copy.title,
    p_excerpt: copy.excerpt,
    p_content: copy.content,
    p_expected_updated_at: expectedUpdatedAt,
  }
}

export async function saveTranslationDraft(client: Client, draft: Copy, expectedUpdatedAt: string | null) {
  return savedTranslation(await translationClient(client)
    .rpc("save_post_translation_draft", copyArgs(draft, expectedUpdatedAt)).single())
}

export async function publishMachineTranslation(client: Client, input: Copy, expectedUpdatedAt: string | null) {
  return savedTranslation(await translationClient(client)
    .rpc("publish_machine_translation", copyArgs(input, expectedUpdatedAt)).single(), true)
}

export async function publishTranslation(
  client: Client,
  postId: string,
  locale: TranslationLocale,
  sourceRevision: number,
  draftUpdatedAt: string,
) {
  return savedTranslation(await translationClient(client).rpc("publish_post_translation", {
    p_post_id: postId,
    p_locale: locale,
    p_source_revision: sourceRevision,
    p_expected_updated_at: draftUpdatedAt,
  }).single(), false)
}

export async function withdrawTranslation(
  client: Client,
  postId: string,
  locale: TranslationLocale,
  expectedUpdatedAt: string,
) {
  const { error } = await translationClient(client).rpc("withdraw_post_translation", {
    p_post_id: postId,
    p_locale: locale,
    p_expected_updated_at: expectedUpdatedAt,
  })
  if (error) storageFailure(error)
}
