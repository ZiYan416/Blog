import { readFileSync, existsSync } from "node:fs"
import { localPicture } from "@/features/sections/model"
import { imageFile } from "../../../lib/store"

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const src = "/media/" + (await params).name
  if (!localPicture.safeParse(src).success || !existsSync(imageFile(src))) return new Response(null, { status: 404 })
  return new Response(readFileSync(imageFile(src)), {
    headers: { "Content-Type": src.endsWith(".gif") ? "image/gif" : "image/webp", "X-Content-Type-Options": "nosniff" },
  })
}
