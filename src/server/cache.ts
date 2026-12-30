import "server-only"

import { revalidatePath, revalidateTag } from "next/cache"
import { requestReaderBuild } from "@/server/reader-build"

export async function invalidatePublishedPosts(affectsReader: boolean) {
  revalidateTag("posts", { expire: 0 })
  revalidateTag("tags", { expire: 0 })
  revalidatePath("/sitemap.xml")
  if (affectsReader) return requestReaderBuild()
}

export function invalidatePublishedComments() {
  // The next guestbook read must reflect moderation and newly approved replies.
  revalidateTag("comments", { expire: 0 })
}
