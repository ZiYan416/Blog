import "server-only"

import { unstable_cache } from "next/cache"
import { createPublicClient } from "@/lib/supabase/public"

// Old installations still have the original posts table. Only a missing column is compatible.
export const supportsPostArchives = unstable_cache(async () => {
  const { error } = await createPublicClient().from("posts").select("archived").limit(1)
  if (error?.code === "42703" && /\barchived\b/i.test(error.message)) return false
  if (error) throw error
  return true
}, ["post-archive-support"], { revalidate: 300, tags: ["posts"] })

export async function activePostFilter() {
  return await supportsPostArchives() ? { archived: false } : {}
}
