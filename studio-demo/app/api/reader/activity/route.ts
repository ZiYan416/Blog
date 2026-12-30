import { recordActivity } from "@/features/analytics/events"
import { reader } from "../../../../lib/origins"
import { recordVisit } from "../../../../lib/visits"

export async function POST(request: Request) {
  return recordActivity(request, reader, recordVisit)
}
