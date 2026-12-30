import "server-only"

import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"
import { SKIP, visit } from "unist-util-visit"
import { z } from "zod"
import type { TranslationLocale, TranslationSource } from "./translations"

export class MicrosoftTranslationError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = "MicrosoftTranslationError"
  }
}

const maximumCharacters = 50_000
const maximumItems = 1_000
const markdown = unified().use(remarkParse).use(remarkGfm)
const protectedInline = /(?:[a-z][a-z\d+.-]*:\/\/|www\.|mailto:)[^\s<>]+|\\[!-~]|&(?:#\d+|#x[\da-f]+|[a-z]+);/gi

function escapeMarkdown(text: string) {
  return text.replace(/[\\\x60*_~<>|&[\]#!]/g, "\\$&")
    .replace(/^(\d{0,9})([.)=+-])(?=\s|$)/, "$1\\$2")
}

// Replace only prose at its original offsets. Re-serializing the entire tree would
// rewrite code fences, reference links, table formatting and hard line breaks.
function collect(value: string, texts: string[], isBody = false) {
  const parts: (string | number)[] = []
  let cursor = 0
  let inCode = 0

  function add(start: number, end: number) {
    const slice = value.slice(start, end)
    const text = slice.trim()
    if (!/\p{L}/u.test(text)) return
    start += slice.length - slice.trimStart().length
    parts.push(value.slice(cursor, start))
    for (let offset = 0; offset < text.length;) {
      let next = Math.min(offset + maximumCharacters, text.length)
      if (next < text.length && /[\uD800-\uDBFF]/.test(text[next - 1])) next--
      parts.push(texts.length)
      texts.push(text.slice(offset, next))
      offset = next
    }
    cursor = start + text.length
  }

  visit(markdown.parse(value), node => {
    if (node.type === "html") {
      for (const match of node.value.matchAll(/<(\/?)(?:code|pre|kbd|samp|script|style|textarea)\b[^>]*>/gi)) {
        inCode = Math.max(0, inCode + (match[1] ? -1 : 1))
      }
      return
    }
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (start === undefined || end === undefined) return
    if (node.type === "link" && value[start] !== "[") return SKIP
    if (node.type === "linkReference" && node.referenceType !== "full") return SKIP
    if (node.type !== "text" || inCode) return

    // A multi-line text node can include quote markers and indentation in its raw range.
    for (const line of value.slice(start, end).matchAll(/[^\r\n]+/g)) {
      const base = start + line.index
      let offset = line[0].search(/[^\s>]/)
      if (offset === -1) continue
      for (const token of line[0].matchAll(protectedInline)) {
        add(base + offset, base + token.index)
        offset = token.index + token[0].length
      }
      add(base + offset, base + line[0].length)
    }
  })

  parts.push(value.slice(cursor))
  return (translated: string[]) => parts.map(part => {
    if (typeof part === "string") return part
    return isBody ? escapeMarkdown(translated[part]) : translated[part]
  }).join("")
}

async function requestTranslation(texts: string[], locale: TranslationLocale, headers: Headers) {
  const endpoint = "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=zh-Hans&to=" + locale
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: "POST", headers, body: JSON.stringify(texts.map(Text => ({ Text }))),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError"
    throw new MicrosoftTranslationError(timeout ? "微软翻译请求超时。" : "无法连接微软翻译服务。")
  }
  if (!response.ok) {
    const message = response.status === 429 ? "微软翻译达到请求或额度限制。" :
      response.status === 401 || response.status === 403 ? "请检查微软翻译密钥、区域和剩余额度。" :
      "微软翻译返回 HTTP " + response.status + "。"
    throw new MicrosoftTranslationError(message, response.status)
  }

  const body: unknown = await response.json().catch(() => null)
  const result = z.array(z.object({
    translations: z.tuple([z.object({ text: z.string().trim().min(1), to: z.literal(locale) })]),
  })).length(texts.length).safeParse(body)
  if (!result.success) throw new MicrosoftTranslationError("微软翻译返回的译文不完整或语言不符。")
  return result.data.map(item => item.translations[0].text.replace(/[\r\n\0]+/g, " "))
}

export async function translatePost(
  source: Pick<TranslationSource, "title" | "excerpt" | "content">,
  locale: TranslationLocale,
) {
  const key = process.env.AZURE_TRANSLATOR_KEY?.trim()
  if (!key) throw new MicrosoftTranslationError("尚未配置微软翻译密钥。")
  const region = process.env.AZURE_TRANSLATOR_REGION?.trim()
  if (!/^[!-~]+$/.test(key) || (region && !/^[a-z0-9-]+$/i.test(region))) {
    throw new MicrosoftTranslationError("微软翻译密钥或区域格式错误。")
  }
  const headers = new Headers({ "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": key })
  if (region) headers.set("Ocp-Apim-Subscription-Region", region)
  if (!source.content?.trim() || !source.title.trim()) throw new MicrosoftTranslationError("原文标题或正文为空。")

  const texts: string[] = []
  const title = collect(source.title, texts)
  const excerpt = collect(source.excerpt ?? "", texts)
  const content = collect(source.content, texts, true)
  const translated: string[] = []
  while (translated.length < texts.length) {
    const batch: string[] = []
    let characters = 0
    for (let index = translated.length; index < texts.length && batch.length < maximumItems; index++) {
      if (characters + texts[index].length > maximumCharacters) break
      characters += texts[index].length
      batch.push(texts[index])
    }
    translated.push(...await requestTranslation(batch, locale, headers))
  }

  const copy = { title: title(translated), excerpt: excerpt(translated), content: content(translated) }
  if (copy.title.length > 200 || copy.excerpt.length > 500 || copy.content.length > 2_000_000) {
    throw new MicrosoftTranslationError("译文超过长度限制，请改用人工编辑。")
  }
  return copy
}
