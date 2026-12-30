import { toText } from "hast-util-to-text"
import rehypeRaw from "rehype-raw"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { unified } from "unified"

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

export function readingMinutes(text: string, lang = "zh-CN") {
  return Math.max(1, Math.round(lang === "en" ? text.split(/\s+/).length / 220 : text.length / 420))
}

export function titleSegments(title: string) {
  return title.split(/(?=（[^（）]+）$)/u)
}
