import { z } from "zod"
import type { ReaderBuildResult } from "@/server/reader-build"
import type { getTranslationState, Translation } from "@/server/translations"

const identity = {
  postId: z.uuid(),
  locale: z.enum(["en", "ja"]),
}
const revision = z.int().positive()
const timestamp = z.iso.datetime({ offset: true })

export const translationCommand = z.discriminatedUnion("type", [
  z.strictObject({
    ...identity,
    type: z.literal("save"),
    sourceRevision: revision,
    expectedUpdatedAt: timestamp.nullable(),
    title: z.string().max(200),
    excerpt: z.string().max(500),
    content: z.string().max(2_000_000),
  }),
  z.strictObject({
    ...identity,
    type: z.literal("publish"),
    sourceRevision: revision,
    expectedUpdatedAt: timestamp,
  }),
  z.strictObject({
    ...identity,
    type: z.literal("withdraw"),
    expectedUpdatedAt: timestamp,
  }),
])

export type TranslationCommand = z.infer<typeof translationCommand>
export type TranslationState = NonNullable<Awaited<ReturnType<typeof getTranslationState>>>
export type TranslationResult =
  | { ok: false; error: string }
  | { ok: true; type: "save"; translation: Translation }
  | { ok: true; type: "publish"; translation: Translation; readerBuild?: ReaderBuildResult }
  | { ok: true; type: "withdraw"; readerBuild?: ReaderBuildResult }
