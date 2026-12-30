"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, Check, Languages, Save } from "lucide-react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { showReaderBuildNotice } from "@/features/admin/reader-build-notice"
import type { Translation, TranslationLocale } from "@/server/translations"
import type { TranslationCommand, TranslationResult, TranslationState } from "../model"

const languages = { en: "英文", ja: "日文" } as const
const locales = ["en", "ja"] as const
type Copy = Pick<Translation, "title" | "excerpt" | "content">
interface Workspace {
  draft?: Translation
  published?: Translation
  copy: Copy
  notice?: string
  error?: string
}

interface Props {
  initial: TranslationState
  action: (input: TranslationCommand) => Promise<TranslationResult>
}

function workspace(initial: TranslationState, locale: TranslationLocale): Workspace {
  const draft = initial.drafts.find(row => row.locale === locale)
  const published = initial.published.find(row => row.locale === locale)
  const { title, excerpt, content } = draft ?? published ?? { title: "", excerpt: "", content: "" }
  return { draft, published, copy: { title, excerpt, content } }
}

function matches(copy: Copy, reference?: Translation) {
  return copy.title === (reference?.title ?? "") && copy.excerpt === (reference?.excerpt ?? "") &&
    copy.content === (reference?.content ?? "")
}

function changed(item: Workspace) {
  return !matches(item.copy, item.draft ?? item.published)
}

export function TranslationEditor({ initial, action }: Props) {
  const { source } = initial
  const [locale, setLocale] = useState<TranslationLocale>("en")
  const [versions, setVersions] = useState(() => ({
    en: workspace(initial, "en"),
    ja: workspace(initial, "ja"),
  }))
  const [pending, setPending] = useState(false)
  const [review, setReview] = useState<"publish" | "withdraw" | null>(null)
  const current = versions[locale]
  const { copy, draft, published } = current
  const label = languages[locale]
  const dirty = changed(current)
  const hasChanges = locales.some(key => changed(versions[key]))
  const outdated = draft && draft.source_revision !== source.translation_revision
  const oldPublication = published && published.source_revision !== source.translation_revision
  const isLive = published && !published.is_machine && !oldPublication && matches(copy, published)
  const complete = Boolean(copy.title.trim() && copy.content.trim())
  const canPublish = source.published && draft && !dirty && !outdated && !isLive && complete

  useEffect(() => {
    if (!hasChanges) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasChanges])

  function update(patch: Partial<Workspace>) {
    setVersions(prev => ({ ...prev, [locale]: { ...prev[locale], error: undefined, notice: undefined, ...patch } }))
  }

  function edit(field: keyof Copy, value: string) {
    update({ copy: { ...copy, [field]: value } })
  }

  async function submit(command: TranslationCommand) {
    setPending(true)
    let result: TranslationResult
    try {
      result = await action(command)
    } catch {
      update({ error: "无法确认操作结果。请保留输入，刷新后核对服务器版本。" })
      return
    } finally {
      setPending(false)
    }
    if (!result.ok) return update({ error: result.error })
    if (result.type === "save") {
      update({ draft: result.translation, notice: `${label}草稿已保存。` })
      return
    }
    const notice = result.type === "publish" ? `${label}译文已发布。` : `${label}译文已撤回。`
    update({
      published: result.type === "publish" ? result.translation : undefined,
      notice: notice + (result.readerBuild ? "" : "请手动重建新版。"),
    })
    showReaderBuildNotice(result.readerBuild)
  }

  const identity = { postId: source.id, locale }
  const sourceRevision = source.translation_revision
  function confirmReview() {
    if (review === "publish" && canPublish && draft) {
      void submit({ ...identity, type: "publish", sourceRevision, expectedUpdatedAt: draft.updated_at })
    } else if (review === "withdraw" && published) {
      void submit({ ...identity, type: "withdraw", expectedUpdatedAt: published.updated_at })
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-10">
      <a href={`/admin/posts/${source.id}/edit`} className="inline-flex items-center gap-2 text-sm text-neutral-500 hover:text-foreground">
        <ArrowLeft className="size-4" /> 返回原文
      </a>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-3 text-2xl font-bold"><Languages className="size-6" />管理译文</h1>
        <div role="group" aria-label="译文语言" className="flex gap-1 rounded-full bg-neutral-100 p-1 dark:bg-neutral-900">
          {locales.map(key => (
            <Button type="button" key={key} variant="ghost" disabled={pending} aria-label={languages[key]} aria-pressed={key === locale}
              className="h-9 rounded-full px-5 aria-pressed:bg-background aria-pressed:shadow-sm"
              onClick={() => setLocale(key)}>
              {languages[key]}
              {changed(versions[key]) && <span aria-label="未保存" className="size-1.5 rounded-full bg-amber-500" />}
            </Button>
          ))}
        </div>
      </div>
      {!source.published && <p role="status" className="text-sm text-neutral-500">原文尚未发布，可先保存译文草稿。</p>}
      {(outdated || oldPublication) && (
        <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
          原文已更新至第 {sourceRevision} 版。
          {outdated && "请对照原文核对译文，重新保存草稿后再审核。"}
          {oldPublication && "已发布的译文基于旧版原文。"}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 space-y-4 rounded-3xl border border-border bg-muted/30 p-4 sm:p-6" aria-label="原文对照">
          <h2 className="flex items-baseline justify-between font-semibold">
            中文原文 <span className="text-sm font-normal text-neutral-500">第 {sourceRevision} 版 · #{source.public_id}</span>
          </h2>
          <div className="space-y-2 text-sm">
            <p className="text-neutral-500">标题</p>
            <p className="min-h-10 break-words text-base">{source.title}</p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="text-neutral-500">摘要</p>
            <p className="min-h-20 break-words leading-6">{source.excerpt || "未填写摘要"}</p>
          </div>
          <label className="block space-y-2 text-sm">
            <span className="text-neutral-500">原文 Markdown</span>
            <Textarea readOnly value={source.content ?? ""} className="h-48 rounded-xl bg-transparent font-mono leading-6 lg:h-[45vh]" />
          </label>
        </section>
        <section className="min-w-0 space-y-4 rounded-3xl border border-border bg-background p-4 shadow-sm sm:p-6" aria-label={label + "译文"}>
          <h2 className="flex flex-wrap items-baseline justify-between gap-2 font-semibold">
            {label}译文
            <span className="text-sm font-normal text-neutral-500">
              {published?.is_machine ? "已发布机器译文" : published ? "已发布人工译文" : "尚未发布"} · {dirty ? "修改未保存" : draft ? "草稿已保存" : "暂无草稿"}
            </span>
          </h2>
          <label className="block space-y-2 text-sm">
            <span>译文标题</span>
            <Input lang={locale} disabled={pending} maxLength={200} value={copy.title}
              className="rounded-xl" onChange={event => edit("title", event.target.value)} />
          </label>
          <label className="block space-y-2 text-sm">
            <span>译文摘要（选填）</span>
            <Textarea lang={locale} disabled={pending} maxLength={500} value={copy.excerpt}
              className="h-20 rounded-xl leading-6" onChange={event => edit("excerpt", event.target.value)} />
          </label>
          <label className="block space-y-2 text-sm">
            <span>译文 Markdown</span>
            <Textarea lang={locale} disabled={pending} value={copy.content} maxLength={2_000_000}
              placeholder="输入或粘贴译文，保留代码块、图片和链接。"
              className="h-[45vh] rounded-xl font-mono leading-6" onChange={event => edit("content", event.target.value)} />
          </label>
        </section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-md text-sm text-neutral-500">
          {current.error ? <p className="text-red-600 dark:text-red-400" role="alert">{current.error}</p> :
            <p role="status">{pending ? "正在提交…" : current.notice ||
              (!complete ? "发布前需填写译文标题和正文。" : "保存草稿不会更改已发布的译文。")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {published && (
            <Button variant="ghost" className="rounded-full" disabled={pending} onClick={() => setReview("withdraw")}>
              撤回译文
            </Button>
          )}
          <Button variant="outline" className="rounded-full" disabled={pending || (!dirty && !outdated && Boolean(draft))}
            onClick={() => void submit({ ...identity, ...copy, type: "save", sourceRevision, expectedUpdatedAt: draft?.updated_at ?? null })}>
            <Save />保存草稿
          </Button>
          <Button className="rounded-full" disabled={pending || !canPublish} onClick={() => setReview("publish")}>
            <Check />审核并发布
          </Button>
        </div>
      </div>
      <AlertDialog open={review !== null} onOpenChange={open => { if (!open) setReview(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{review === "withdraw" ? "撤回" : "审核"}{label}译文</AlertDialogTitle>
            <AlertDialogDescription>
              {review === "withdraw" ? "撤回后保留草稿，中文原文和其他语言保持不变。" :
                `请核对第 ${sourceRevision} 版中文原文、译文与图片链接。确认后将作为人工译文公开，自动翻译不会覆盖它。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {review === "publish" && (
            <div className="max-h-[42dvh] space-y-3 overflow-auto break-words rounded-xl bg-muted/50 p-4" lang={locale}>
              <p className="font-semibold">{copy.title}</p>
              {copy.excerpt && <p className="text-sm text-muted-foreground">{copy.excerpt}</p>}
              <pre className="whitespace-pre-wrap text-sm leading-6">{copy.content}</pre>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmReview}>{review === "withdraw" ? "确认撤回" : "确认发布"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
