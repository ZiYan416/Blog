import { useDeferredValue, useMemo } from "react"
import { blogTitle } from "@/features/reader/titles"
import { readerUrl } from "@/lib/reader-url"
import { getPostPath } from "../post-path"
import { getPostExcerpt } from "../reading"

type SearchPreviewProps = { title: string; content: string; excerpt: string; publicId?: number }

export default function SearchPreview({ title, content, excerpt, publicId }: SearchPreviewProps) {
  const source = useDeferredValue(excerpt ? "" : content)
  const lead = useMemo(() => source ? getPostExcerpt(source) : "", [source])
  const site = readerUrl("/")
  const host = site?.startsWith("https://") ? new URL(site).host : "blog.suzijay.com"

  return (
    <div>
      <small>{host}{publicId && getPostPath(publicId)}</small>
      <strong>{title ? title + " · " + blogTitle.zh : "文章标题"}</strong>
      <p>{excerpt || lead || title || "写下正文后，导语会显示在这里。"}</p>
    </div>
  )
}
