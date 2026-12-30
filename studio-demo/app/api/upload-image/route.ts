import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import sharp from "sharp"
import { commit, imageFile, readStore } from "../../../lib/store"

export async function POST(request: Request) {
  const file = (await request.formData()).get("file")
  if (!(file instanceof File) || !file.size || file.size > 15 * 1024 * 1024) {
    return Response.json({ error: "请选择 15 MB 以内的图片。" }, { status: 400 })
  }

  const image = sharp(await file.arrayBuffer(), { limitInputPixels: 60_000_000 })
  let converted
  try {
    const { format } = await image.metadata()
    if (!["jpeg", "png", "webp", "gif", "heif", "avif"].includes(format)) {
      return Response.json({ error: "不支持这种图片格式。" }, { status: 400 })
    }
    converted = await image.autoOrient().resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 89 }).toBuffer({ resolveWithObject: true })
  } catch (error) {
    console.error("图片解码失败", error)
    return Response.json({ error: "请确认图片文件完整且像素数不超过 6000 万。" }, { status: 400 })
  }

  const hash = createHash("sha256").update(converted.data).digest("hex").slice(0, 32)
  const src = "/media/" + hash + ".webp"
  const db = readStore()
  writeFileSync(imageFile(src), converted.data)
  db.pictures[src] = { src, thumbnail: src, width: converted.info.width, height: converted.info.height }
  commit(db)
  return Response.json({ url: src })
}
