import "server-only"

import { revalidatePath, revalidateTag } from "next/cache"
import { requestReaderBuild } from "@/server/reader-build"

export async function invalidatePublishedPosts(affectsReader: boolean) {
  revalidateTag("posts", "max")
  revalidateTag("tags", "max")
  revalidatePath("/sitemap.xml")
  if (affectsReader) return requestReaderBuild()
}

export function invalidatePublishedComments() {
  // The next guestbook read must reflect moderation and newly approved replies.
  revalidateTag("comments", { expire: 0 })
}
