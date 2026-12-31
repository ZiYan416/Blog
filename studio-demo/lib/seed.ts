import { randomUUID } from "node:crypto"
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import sharp from "sharp"
import type { ReaderPost } from "../../reader/src/lib/content"
import type { Picture, Sections } from "../../reader/src/lib/sections"
import { sectionRow, type SectionContent } from "../../src/features/sections/model"
import type { DemoStore } from "./store"
import { manualExcerpt } from "../../src/features/posts/reading"
import { file, folder, imageFile, publicDir, publish, readStore } from "./store"

type Preview = {
  config: { preview: boolean; settings: DemoStore["defaults"]; fonts: string[]; imageHost: string }
  source: { posts: { public_id: number; content: string }[]; images: Record<string, string> }
  posts: ReaderPost[]
  sections: Sections
  translations: DemoStore["translations"]
}

async function initialize() {
  const path = resolve("../reader/.cache/studio-seed.json")
  if (!existsSync(path)) throw new Error("请先在博客根目录运行 npm run reader:demo，准备公开文章与本机样例。")
  const { source, posts, sections, config, translations }: Preview = JSON.parse(readFileSync(path, "utf8"))
  if (!config.preview || !source || !posts.length) throw new Error("演示初始内容无效，请重新运行 npm run reader:demo。")

  const assets = resolve("../reader/public")
  mkdirSync(folder, { recursive: true })
  cpSync(resolve(assets, "media"), resolve(folder, "media"), { recursive: true })
  for (const dir of ["fonts", "link-icons"]) cpSync(resolve(assets, dir), resolve(folder, "assets", dir), { recursive: true })
  for (const name of ["signature.svg", "suzi-jay.svg", "moon.webp", "moonwatcher.webp"]) {
    copyFileSync(resolve(assets, name), resolve(folder, "assets", name))
  }

  const pictures: DemoStore["pictures"] = {}
  for (const src of new Set(Object.values(source.images))) {
    const { width, height, pageHeight } = await sharp(imageFile(src)).metadata()
    pictures[src] = { src, width, height: pageHeight ?? height, thumbnail: src }
  }
  const sources = new Map(source.posts.map(row => [row.public_id, row.content]))
  const articles = posts.map(post => {
    if (post.cover) pictures[post.cover.src] = post.cover
    let content = sources.get(post.public_id)
    if (content === undefined) throw new Error("缺少公开原文 " + post.public_id)
    for (const [src, local] of Object.entries(source.images)) content = content.replaceAll(src, local)
    return {
      id: randomUUID(), public_id: post.public_id, created_at: post.created_at, updated_at: post.updated_at,
      published: post, snapshot: {
        excerpt: manualExcerpt(content, post.excerpt),
        title: post.title, slug: post.slug, content, coverImage: post.cover?.src ?? "", tags: post.tags.map(tag => tag.name),
      },
    }
  })
  const preview = (entry: SectionContent) => {
    const date = new Date().toISOString()
    return sectionRow.parse({ id: randomUUID(), draft: entry, published: entry, updated_at: date, published_at: date })
  }
  const photo = (p: Picture) => ({ url: p.src, caption: p.caption })
  const samples = [
    ...sections.notes.map(item => preview({ kind: "notes", date: item.date, text: item.text, images: item.images.map(photo) })),
    ...sections.gallery.map((item, i) => preview({ kind: "gallery", date: item.date, title: "文章封面 · " + (i + 1), images: item.images.map(photo) })),
    ...sections.friends.map(item => preview({
      kind: "friends", url: item.url, title: item.title || (item.id === "images" ? "图床" : "状态监控"), description: item.description,
    })),
  ]
  const data: DemoStore = {
    posts: articles, revision: 0, autosaves: [], comments: [], sections: samples, samples: samples.map(s => s.id),
    defaults: config.settings, settings: null, fonts: config.fonts, imageHost: config.imageHost, translations, pictures,
  }
  writeFileSync(file, JSON.stringify(data), { flag: "wx" })
}

export async function prepareDemo() {
  if (!existsSync(file)) await initialize()
  const data = readStore()
  mkdirSync(publicDir, { recursive: true })
  cpSync(resolve(folder, "assets"), publicDir, { recursive: true })
  cpSync(resolve("../reader/link-icons"), resolve(publicDir, "link-icons"), { recursive: true })
  mkdirSync("public/fonts", { recursive: true })
  cpSync(resolve("../reader/link-icons"), resolve("public/link-icons"), { recursive: true })
  for (const name of ["blog-mark.svg", "blog-touch.png", "blog-512.png", "blog.webmanifest"]) {
    const source = resolve("../reader/public", name)
    copyFileSync(source, resolve(publicDir, name))
    copyFileSync(source, resolve("public", name === "blog-mark.svg" ? "icon.svg" : name))
  }
  for (const locale of ["en", "ja"]) {
    cpSync(resolve("../reader/public", locale, "blog.webmanifest"), resolve(publicDir, locale, "blog.webmanifest"))
  }
  for (const name of ["studio-wenkai.woff2", "studio-latin.woff2", "WenKai-OFL.txt"]) copyFileSync(resolve("../public/fonts", name), resolve("public/fonts", name))
  publish(data)
  console.log("工作台已加载 " + data.posts.length + " 篇文章，数据保存在 " + folder)
}
