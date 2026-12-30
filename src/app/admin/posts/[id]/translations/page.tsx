import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { editTranslation } from "@/features/translations/actions"
import { TranslationEditor } from "@/features/translations/components/translation-editor"
import { translationsEnabled } from "@/features/translations/config"
import type { TranslationState } from "@/features/translations/model"
import { getLoginRedirect } from "@/lib/admin-data"
import { AccessError, requireAdmin } from "@/lib/server-auth"
import { createClient } from "@/lib/supabase/server"
import { getTranslationState, TranslationStorageError } from "@/server/translations"

export default async function TranslationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!translationsEnabled() || !z.uuid().safeParse(id).success) notFound()

  const supabase = await createClient()
  let initial: TranslationState | null
  try {
    await requireAdmin(supabase)
    initial = await getTranslationState(supabase, id)
  } catch (error) {
    if (error instanceof AccessError) {
      redirect(error.status === 401 ? getLoginRedirect(`/admin/posts/${id}/translations`) : "/")
    }
    if (error instanceof TranslationStorageError) {
      return (
        <div className="mx-auto max-w-xl space-y-4 px-5 py-16">
          <p role="alert">{error.message}</p>
          <Link className="underline" href={`/admin/posts/${id}/edit`}>返回原文</Link>
        </div>
      )
    }
    throw error
  }
  if (!initial) notFound()
  return <TranslationEditor key={id} initial={initial} action={editTranslation} />
}
