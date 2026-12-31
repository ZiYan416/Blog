"use server"

import { revalidatePath } from "next/cache"
import { AccessError } from "@/lib/server-auth"
import { articleWriter } from "@/server/publication/articles"
import type { ArchiveAction } from "./archive"

export const setPostArchive: ArchiveAction = async input => {
  try {
    const writer = await articleWriter()
    const result = await writer.archive(input)
    if ("error" in result) return result
    revalidatePath("/dashboard/posts")
    revalidatePath("/dashboard")
    return result
  } catch (error) {
    if (error instanceof AccessError) return { error: error.message }
    throw error
  }
}
