import { z } from "zod"
import type { ReaderBuildResult } from "@/server/reader-build"

export const archiveLimit = 100
export const archiveChange = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(archiveLimit).refine(ids => new Set(ids).size === ids.length),
  archived: z.boolean(),
})
export type ArchiveChange = z.infer<typeof archiveChange>
export type ArchiveAction = (change: ArchiveChange) => Promise<{ error: string } | { build?: ReaderBuildResult }>
export const archiveConflict = "文章的发布或归档状态已变化。请刷新后重新选择。"
