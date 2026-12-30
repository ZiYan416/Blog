import { AnalyticsTabsWrapper } from "@/features/admin/components/analytics-tabs-wrapper"
import { getReaderReport } from "@/lib/analytics-helpers"
import { studioSession } from "@/features/studio/guard"

export default async function StatsPage() {
  const { db } = await studioSession()
  return <AnalyticsTabsWrapper data={await getReaderReport(db)} />
}
