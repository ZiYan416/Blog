import { ReaderBuildButton } from "@/features/admin/components/reader-build-button"
import { TranslationBackfill } from "@/features/admin/components/translation-backfill"
import { automaticTranslationsEnabled } from "@/features/translations/config"

interface DashboardHeaderProps {
  displayName?: string
  isAdmin: boolean
  publishedPostIds: string[]
}

export function DashboardHeader({ isAdmin, publishedPostIds }: DashboardHeaderProps) {
  if (!isAdmin) return null
  return (
    <>
      {publishedPostIds.length > 0 && automaticTranslationsEnabled() && <TranslationBackfill postIds={publishedPostIds} />}
      {process.env.READER_DEPLOY_HOOK_URL?.trim() && <ReaderBuildButton />}
    </>
  )
}
