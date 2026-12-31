import { z } from "zod"
import { secureUrl } from "../sections/model"

const intro = z.object({
  greeting: z.string().trim().max(60, "问候最多 60 字"),
  byline: z.string().trim().max(120, "短句最多 120 字"),
  bio: z.string().trim().max(700, "引文最多 700 字"),
}).strict()

export const siteSettings = z.object({
  zh: intro.refine(value => value.greeting && value.byline && value.bio, "请完整填写中文问候、短句和引文"),
  en: intro,
  ja: intro,
  links: z.object({ home: secureUrl, images: secureUrl, status: secureUrl }).strict(),
}).strict()

export const settingsChange = z.object({
  action: z.enum(["save", "publish"]),
  version: z.iso.datetime({ offset: true }).nullable(),
  content: siteSettings,
}).strict()

export const settingsRow = z.object({
  draft: siteSettings,
  published: siteSettings.nullable(),
  updated_at: z.iso.datetime({ offset: true }),
})

export type SiteSettings = z.infer<typeof siteSettings>
export type SettingsRow = z.infer<typeof settingsRow>
export type SettingsChange = z.infer<typeof settingsChange>
export type Language = "zh" | "en" | "ja"

export function homeIntro(settings: SiteSettings, locale: Language) {
  const fields = settings[locale]
  return {
    greeting: fields.greeting || settings.zh.greeting,
    byline: fields.byline || settings.zh.byline,
    bio: fields.bio || settings.zh.bio,
  }
}

export function defaultSiteSettings(imageHost: string): SiteSettings {
  return {
    zh: {
      greeting: "你好，我是 Suzi Jay。",
      byline: "写代码，偶尔也写点 Bug。",
      bio: "项目和随手做的小东西，大多放在 GitHub。\n这里记下折腾的过程，还有一路踩过的坑。",
    },
    en: {
      greeting: "Hi, I’m Suzi Jay.",
      byline: "I write code. Sometimes bugs, too.",
      bio: "Most of my projects and little experiments live on GitHub.\nHere I write about what worked and what tripped me up.",
    },
    ja: {
      greeting: "こんにちは、Suzi Jayです。",
      byline: "コードを書いています。たまにバグも。",
      bio: "プロジェクトやちょっとした実験は、主に GitHub に置いています。\nここでは、試行錯誤の過程やつまずいたことを書き留めています。",
    },
    links: { home: "https://suzijay.com/", images: new URL(imageHost).href, status: "https://status.lunalbl.com/" },
  }
}
