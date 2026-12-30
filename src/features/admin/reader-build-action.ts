"use server"

import { requireAdmin } from "@/lib/server-auth"
import { createClient } from "@/lib/supabase/server"
import { requestReaderBuild } from "@/server/reader-build"

export async function retryReaderBuild() {
  await requireAdmin(await createClient())
  return requestReaderBuild()
}
