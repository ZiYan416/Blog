import { toText } from "hast-util-to-text"
import rehypeRaw from "rehype-raw"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { unified } from "unified"
import { normalizeMarkdownBlockBoundaries } from "./markdown-normalization"

export const readingProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSanitize, {
    ...defaultSchema,
    // 只允许已在本地生成的 img。picture/source 的 srcset 不能绕开该约束。
    tagNames: [...(defaultSchema.tagNames ?? []).filter(tag => tag !== "source"), "t"],
  })

export function readingText(source: string) {
  const tree = readingProcessor.runSync(readingProcessor.parse(source))
  return toText(tree).replace(/\s+/g, " ").trim()
}

/** The editor and the public renderer both read the same sanitized Markdown. */
export function getPostExcerpt(content: string) {
  const source = normalizeMarkdownBlockBoundaries(content.trim())
  const tree = readingProcessor.runSync(readingProcessor.parse(source))
  let lead = ""
  for (const block of tree.children) {
    if (block.type !== "element") continue
    if (lead && /^h[1-6]$/.test(block.tagName)) break
    if (block.tagName !== "p") continue
    const prose = block.children.some(child => child.type === "text" ? child.value.trim()
      : child.type === "element" && !["code", "img", "br"].includes(child.tagName) && toText(child).trim())
    if (!prose) continue
    const line = toText(block).replace(/\s+/g, " ").trim()
    if (!line || /^https?:\/\/\S+$/i.test(line)) continue
    lead += (lead ? " " : "") + line
    if (lead.length >= 150) break
  }
  const chars = Array.from(lead.slice(0, 302))
  if (chars.length <= 150) return lead
  const prefix = chars.slice(0, 149).join("")
  const sentence = prefix.match(/^.{50,}[。！？!?]|\S.{49,}\.(?=\s)/u)
  return sentence ? sentence[0] : prefix.trimEnd() + "…"
}

export function manualExcerpt(content: string, saved: string | null | undefined) {
  const value = saved?.trim()
  return value && value !== getPostExcerpt(content) ? value : ""
}

export function readingMinutes(text: string, lang = "zh-CN") {
  return Math.max(1, Math.round(lang === "en" ? text.split(/\s+/).length / 220 : text.length / 420))
}

export function titleSegments(title: string) {
  return title.split(/(?=（[^（）]+）$)/u)
}
