import "server-only"

import { createHash } from "node:crypto"
import { readdirSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { download, downloadCover, trustedSource } from "../../../reader/src/lib/images"

const icons = new Set(readdirSync(join(process.cwd(), "reader/link-icons")))
export function siteIcon(host: string) {
  if (icons.has(host + ".png")) return "/link-icons/" + host + ".png"
}

export type MediaIndex = Record<string, string>

// The route accepts a digest, never a URL. Only a published card, section or
// sanitized article can add a source to its own index.
export function mediaPath(index: MediaIndex, scope: string, src: string) {
  const id = createHash("sha256").update(src).digest("hex").slice(0, 32)
  const path = "/_media/" + scope + "/" + id
  index[path] = src
  return path
}

export function photo(index: MediaIndex, src: string, article = false) {
  return {
    src: mediaPath(index, article ? "cover" : "photo", src),
    thumbnail: mediaPath(index, article ? "thumb" : "preview", src),
  }
}

export async function serveImage(index: MediaIndex, path: string) {
  const src = index[path]
  if (!src) return new Response(null, { status: 404 })
  const variant = path.split("/")[2]
  const storage = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  const url = trustedSource(src, storage, variant === "thumb" || variant === "cover" ? "封面" : "正文")
  const original = variant === "body" ? await download(url) : await downloadCover(url)
  const bounds = variant === "thumb" ? [176, 100] : variant === "preview" ? [720, 900] : null
  const image = bounds
    ? await sharp(original).resize(bounds[0], bounds[1], { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    : original
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": image.toString("ascii", 0, 3) === "GIF" ? "image/gif" : "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  })
}
