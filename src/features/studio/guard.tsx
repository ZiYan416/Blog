import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { AccessError, requireAdmin } from "@/lib/server-auth"
import { getLoginRedirect } from "@/lib/admin-data"
import { readerUrl } from "@/lib/reader-url"
import { SignOutButton } from "@/features/auth/components/sign-out-button"
import { StudioShell } from "./studio-shell"

export const studioSession = cache(async () => {
  const db = await createClient()
  try {
    const user = await requireAdmin(db)
    return { db, user }
  } catch (error) {
    if (!(error instanceof AccessError)) throw error
    redirect(error.status === 401 ? getLoginRedirect("/dashboard") : "/profile")
  }
})

export async function StudioLayout({ children }: { children: React.ReactNode }) {
  await studioSession()
  return <StudioShell reader={readerUrl("/")} signOut={<SignOutButton className="studio-exit" />}>{children}</StudioShell>
}
