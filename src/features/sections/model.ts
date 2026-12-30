import { z } from "zod"

export const secureUrl = z.string().trim().max(2048).refine((value) => {
  const url = URL.parse(value)
  return url?.protocol === "https:" && !url.username && !url.password && !url.port
}, "请填写完整的 HTTPS 网址，不要包含账号、密码或端口").transform(value => new URL(value).href)

export const localPicture = z.string().regex(/^\/media\/[a-f0-9]{32}\.(?:webp|gif)$/)

const picture = z.object({
  url: z.union([secureUrl, localPicture], { error: "请填写完整的 HTTPS 图片网址" }),
  caption: z.string().trim().max(240, "图注最多 240 字"),
}).strict()

const date = z.iso.date("请选择日期")
const title = z.string().trim().min(1, "请填写名称").max(80, "名称最多 80 字")

export const sectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("notes"),
    date,
    text: z.string().trim().min(1, "请写点内容").max(3000, "每条碎片最多 3000 字"),
    images: z.array(picture).max(9, "一条碎片最多配 9 张图"),
  }).strict(),
  z.object({
    kind: z.literal("gallery"),
    date,
    title,
    images: z.array(picture).min(1, "请添加照片").max(60, "每组最多 60 张照片"),
  }).strict(),
  z.object({
    kind: z.literal("friends"),
    title,
    url: secureUrl,
    description: z.string().trim().max(180, "简介最多 180 字"),
  }).strict(),
])

export type SectionContent = z.infer<typeof sectionSchema>
export const sectionNames = { notes: "碎片", gallery: "相册", friends: "友人" }
export function sectionKind(key?: string) {
  return key === "gallery" || key === "friends" ? key : "notes"
}

export type SectionImage = z.infer<typeof picture>

export const sectionRow = z.object({
  id: z.uuid(),
  draft: sectionSchema,
  published: sectionSchema.nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  published_at: z.iso.datetime({ offset: true }).nullable(),
})

export type SectionRow = z.infer<typeof sectionRow>

const entryVersion = sectionRow.pick({ id: true, updated_at: true })
export const sectionChange = z.discriminatedUnion("action", [
  z.object({
    action: z.enum(["save", "publish"]),
    current: entryVersion.nullable(),
    content: sectionSchema,
  }).strict(),
  z.object({ action: z.literal("withdraw"), current: entryVersion }).strict(),
])
export type SectionChange = z.infer<typeof sectionChange>
