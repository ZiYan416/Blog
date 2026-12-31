import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { AccessError, requireAdmin } from "@/lib/server-auth"
import { studioDestination } from "@/lib/auth"
import { readerUrl } from "@/lib/reader-url"
import { blogTitle } from "@/features/reader/titles"
import { StudioLogin } from "@/features/studio/studio-login"

export const metadata = {
  title: { absolute: `站长登录 · ${blogTitle.zh}` },
  robots: { index: false, follow: false },
}

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[]; error?: string }>
}) {
  const params = await searchParams
  const next = studioDestination(typeof params.next === "string" ? params.next : null)
  const db = await createClient()
  try {
    await requireAdmin(db)
  } catch (error) {
    if (!(error instanceof AccessError)) throw error
    return <StudioLogin next={next} reader={readerUrl("/") ?? "/"}
      denied={error.status === 403} failed={params.error === "signin"} />
  }
  redirect(next)
}
