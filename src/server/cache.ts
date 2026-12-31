import "server-only"

import { revalidatePath, revalidateTag } from "next/cache"

export type PublicationChange = "posts" | "sections" | "settings"

// Call only after committing a public change. The reading site uses the same
// data tags, while its independent edge cache expires within one short window.
export function publicationChanged(kind: PublicationChange) {
  revalidateTag(kind, { expire: 0 })
  if (kind === "posts") {
    revalidateTag("tags", { expire: 0 })
    revalidatePath("/post")
    revalidatePath("/tag")
    revalidatePath("/sitemap.xml")
  }
}

export function invalidatePublishedComments() {
  revalidateTag("comments", { expire: 0 })
}
