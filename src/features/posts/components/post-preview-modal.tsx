"use client"

import { useMemo, useState } from "react"
import { compareArticle } from "../review"
import { CalendarDays, Clock3, Send, Tags, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { SafeImage } from "@/components/ui/safe-image"
import { MarkdownRenderer } from "./markdown-renderer"
import { readingMinutes, readingText, titleSegments } from "../reading"
import { normalizeMarkdownBlockBoundaries } from "../markdown-normalization"
import type { EditablePost } from "../publication"
import type { PostAutosaveSnapshot } from "../autosave-model"

type PreviewProps = {
  post: PostAutosaveSnapshot
  original?: EditablePost
  saving: boolean
  onClose: () => void
  onPublish?: () => void
  returnLabel?: string
}

function Changes({ original, post }: { original: EditablePost; post: PostAutosaveSnapshot }) {
  const old = original.snapshot
  const { fields, lines, coverChanged, bodyChanged } = useMemo(() => compareArticle(old, post), [old, post])
  return (
    <section className="review-diff" aria-label="修改对照">
      <p>{original.published ? "已发布版本" : "上次保存"} · {formatDate(original.updated_at)}<span>− 原文</span><span>＋ 本次修改</span></p>
      {!fields.length && !coverChanged && !bodyChanged && <p>与上次保存的内容一致。</p>}
      {fields.map(([label, left, right]) => <div key={label}>
        <h3>{label}</h3><del>− {left || "无"}</del><ins>＋ {right || "无"}</ins>
      </div>)}
      {coverChanged && <div>
        <h3>文章封面</h3>
        <div className="review-covers">{[old.coverImage, post.coverImage].map((url, i) =>
          <div key={i}><small>{i ? "本次封面" : "原封面"}</small>
            {url ? <SafeImage src={url} alt={i ? "本次封面" : "原封面"} width={240} height={140} /> : "无"}</div>
        )}</div>
      </div>}
      {bodyChanged && <div><h3>正文</h3>
        {lines ? lines.map(({ added, removed, value, count }, i) => {
          if (added) return <ins key={i}>＋ {value}</ins>
          if (removed) return <del key={i}>− {value}</del>
          return count > 5
            ? <details key={i}><summary>展开 {count} 行相同内容</summary><pre>{value}</pre></details>
            : <pre key={i}>{value}</pre>
        }) : <><del>− {old.content}</del><ins>＋ {post.content}</ins></>}
      </div>}
    </section>
  )
}

const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" })
function formatDate(value: string) {
  return date.format(new Date(value)).replaceAll("-", ".")
}

export function PostPreviewModal({ post, original, saving, onClose, onPublish, returnLabel = "继续编辑" }: PreviewProps) {
  const [compare, setCompare] = useState(Boolean(onPublish && original?.published))
  const [createdAt] = useState(() => original?.published ? original.created_at : new Date().toISOString())
  const time = useMemo(() => readingMinutes(readingText(normalizeMarkdownBlockBoundaries(post.content))), [post.content])
  const parts = titleSegments(post.title || "未命名文章")
  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}>
      <DialogContent showCloseButton={false} className="studio writer-preview" aria-busy={saving}>
        <DialogTitle className="sr-only">{onPublish ? "发布前核对" : "文章预览"}</DialogTitle>
        <DialogDescription className="sr-only">检查文章标题、封面、标签和正文。</DialogDescription>
        <header className="review-top">
          <div className="studio-tabs">
            <button type="button" aria-pressed={!compare} onClick={() => setCompare(false)}>阅读预览</button>
            {original && <button type="button" aria-pressed={compare} onClick={() => setCompare(true)}>修改对照</button>}
          </div>
          <button type="button" aria-label="关闭文章预览" disabled={saving} onClick={onClose}><X size={19} /></button>
        </header>
        <div className="review-scroll" key={String(compare)}>
          <div className="review-sheet">
            <h1>{parts.length > 1 ? parts.map((part, i) => <span key={i}>{part}</span>) : parts[0]}</h1>
            <div className="review-meta">
              <div>
                <time dateTime={createdAt}><CalendarDays />{formatDate(createdAt)}</time>
                <span><Clock3 />约 {time} 分钟</span>
                {post.tags.length > 0 && <span><Tags />{post.tags.join("  ·  ")}</span>}
              </div>
              {post.coverImage && <SafeImage src={post.coverImage} alt="文章封面" width={92} height={55} />}
            </div>
            {compare && original ? <Changes post={post} original={original} /> :
              <MarkdownRenderer readingPreview content={post.content || "还没有正文。"} />}
          </div>
        </div>
        {onPublish && <footer>
          <span>{original?.published ? "确认后，读者将看到本次修订。" : "确认后，文章将公开显示。"}</span>
          <Button variant="outline" disabled={saving} onClick={onClose}>{returnLabel}</Button>
          <Button disabled={saving} onClick={onPublish}><Send />{saving ? "发布中…" : "确认发布"}</Button>
        </footer>}
      </DialogContent>
    </Dialog>
  )
}
