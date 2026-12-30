import { z } from "zod"

export interface PublicMessage {
  id: string
  name: string | null
  content: string
  date: string
  replies: PublicMessage[]
}

export const guestbookDraft = z.object({
  type: z.literal("guestbook:draft"),
  content: z.string().trim().min(1).max(5000),
  parentId: z.uuid().nullable(),
})
export type GuestbookDraft = z.infer<typeof guestbookDraft>
