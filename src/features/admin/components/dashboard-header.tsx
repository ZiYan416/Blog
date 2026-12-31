import { TranslationBackfill } from "@/features/admin/components/translation-backfill"
import { automaticTranslationsEnabled } from "@/features/translations/config"

interface DashboardHeaderProps {
  isAdmin: boolean
  publishedPostIds: string[]
}

export function DashboardHeader({ isAdmin, publishedPostIds }: DashboardHeaderProps) {
  if (!isAdmin || !publishedPostIds.length || !automaticTranslationsEnabled()) return null
  return <footer className="studio-tools"><TranslationBackfill postIds={publishedPostIds} /></footer>
}
