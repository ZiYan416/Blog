"use client"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  FilePenLine,
  CloudOff,
  Eye,
  Image as ImageIcon,
  ImagePlus,
  SlidersHorizontal,
  Languages,
  Loader2,
  Search,
  Save,
  Send,
  Upload,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Editor from "@/features/posts/editor/editor"
import { TagSelector } from "@/features/posts/components/tag-selector"
import { BackToTop } from "@/components/ui/back-to-top"
import { SafeImage } from "@/components/ui/safe-image"
import { useToast } from "@/hooks/use-toast"
import { planPostWrite, prepareArticle, versionTag, type EditablePost, type PostIntent } from "../publication"
import "./writer.css"
import { getErrorMessage } from "@/lib/errors"
import { usePostTags } from "@/features/posts/hooks/use-post-tags"
import { usePostCoverUpload } from "@/features/posts/hooks/use-post-cover-upload"
import {
  usePostAutosave,
  type PostAutosaveRecovery,
  type PostAutosaveStatus,
} from "@/features/posts/hooks/use-post-autosave"
import { arePostAutosaveSnapshotsEqual, type PostAutosaveSnapshot } from "@/features/posts/autosave-model"

const PostPreviewModal = dynamic(
  () =>
    import("@/features/posts/components/post-preview-modal").then(
      (module) => module.PostPreviewModal,
    ),
  { ssr: false },
)

const SearchPreview = dynamic(() => import("./search-preview"))

function preloadPostPreview() {
  void import("@/features/posts/components/post-preview-modal")
}

interface PostFormProps {
  initial?: EditablePost
  loadTagsAction: () => Promise<string[]>
  local?: boolean
  allowTranslations?: boolean
}

const EMPTY_AUTOSAVE_SNAPSHOT: PostAutosaveSnapshot = {
  title: "",
  slug: "",
  content: "",
  coverImage: "",
  tags: [],
}

export function PostForm({ initial, loadTagsAction, local = false, allowTranslations }: PostFormProps) {
  const router = useRouter()
  const { toast } = useToast()
  const isEditing = !!initial
  const postId = initial?.id
  const initialSnapshot = initial?.snapshot ?? EMPTY_AUTOSAVE_SNAPSHOT
  const isPublished = initial?.published ?? false
  const articlePublicId = initial?.public_id
  const [saving, setSaving] = useState(false)
  const [uploadingEditorImages, setUploadingEditorImages] = useState(false)
  const [title, setTitle] = useState(initialSnapshot.title)
  const [slug, setSlug] = useState(initialSnapshot.slug)
  const [coverImage, setCoverImage] = useState(initialSnapshot.coverImage)
  const [content, setContent] = useState(initialSnapshot.content)
  const [excerpt, setExcerpt] = useState(initialSnapshot.excerpt ?? "")
  const [tags, setTags] = useState(initialSnapshot.tags)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [review, setReview] = useState<{ article: PostAutosaveSnapshot; publish: boolean; version?: string } | null>(null)
  const markdownInputRef = useRef<HTMLInputElement>(null)
  const { availableTags, loadingTags, refreshTags } = usePostTags(loadTagsAction)
  const handleCoverUploaded = useCallback((url: string) => {
    setCoverImage(url)
  }, [])
  const {
    inputRef: coverInputRef,
    uploading,
    uploadCover,
  } = usePostCoverUpload(
    handleCoverUploaded,
    articlePublicId
  )

  const autosaveSnapshot = useMemo<PostAutosaveSnapshot>(
    () => ({ title, slug, content, excerpt, coverImage, tags }),
    [content, coverImage, excerpt, slug, tags, title],
  )
  const applyAutosaveSnapshot = useCallback(
    (snapshot: PostAutosaveSnapshot) => {
      setTitle(snapshot.title)
      setSlug(snapshot.slug)
      setContent(snapshot.content)
      setExcerpt(snapshot.excerpt ?? initialSnapshot.excerpt ?? "")
      setCoverImage(snapshot.coverImage)
      setTags(snapshot.tags)
    },
    [initialSnapshot.excerpt],
  )
  const autosave = usePostAutosave({
    enabled: true,
    postId: postId || null,
    basePostUpdatedAt: initial?.updated_at ?? null,
    initialSnapshot,
    snapshot: autosaveSnapshot,
    paused: saving || uploadingEditorImages || uploading,
    onRecover: applyAutosaveSnapshot,
  })

  const importMarkdown = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = ({ target }) => {
      if (typeof target?.result !== "string") return
      setContent(target.result)
      if (!title) {
        const heading = target.result.match(/^#\s+(.+)$/m)
        if (heading) setTitle(heading[1].trim())
      }
    }
    reader.readAsText(file)
    if (markdownInputRef.current) markdownInputRef.current.value = ""
  }

  const savePost = useCallback(
    async (intent: PostIntent, article: PostAutosaveSnapshot) => {
      const published = intent === "publish"
      const withdraw = intent === "withdraw"
      if (autosave.recovery) {
        toast({
          title: "请先处理自动保存内容",
          description: "恢复或丢弃较新的草稿后，才能继续保存与发布。",
          variant: "warning",
        })
        return
      }

      if (!article.title) {
        toast({ title: "标题不能为空", variant: "destructive" })
        return
      }

      if (withdraw && !window.confirm("确认撤下这篇文章？当前内容会保留为草稿，阅读站更新后读者将无法访问。")) return

      const plan = planPostWrite(initial, intent, article)
      if (plan.kind === "write") setSaving(true)
      try {
        if (plan.kind === "revision") {
          const saved = await autosave.flush({ force: true })
          if (saved) {
            toast({ title: "修订草稿已保存", description: "读者仍会看到上一次发布的版本。" })
          } else {
            toast({ title: "修订尚未确认保存", description: "请查看自动保存状态，处理冲突或稍后重试。", variant: "warning" })
          }
          return
        }
        const response = await fetch(plan.endpoint, {
          method: plan.method, headers: plan.headers, body: JSON.stringify(plan.payload),
        })
        const result = await response.json()

        if (!response.ok || result.error) {
          throw new Error(
            result.error || (isEditing ? "更新文章失败" : "创建文章失败")
          )
        }

        const autosaveCleared = await autosave.clearAutosave()
        toast({
          title: published
            ? isEditing
              ? "文章已更新"
              : "发布成功"
            : withdraw ? "文章已撤下并保留为草稿" : "草稿已保存",
          description: !autosaveCleared ? "内容已保存，有未清理的草稿。请核对是否来自其他标签页。"
            : local && (published || withdraw) ? "阅读站已更新。" : undefined,
          variant: autosaveCleared ? "default" : "warning",
        })
        router.push("/dashboard/posts")
        router.refresh()
      } catch (error) {
        toast({
          title: isEditing ? "更新失败" : "保存失败",
          description: getErrorMessage(error, "文章保存失败"),
          variant: "destructive",
        })
      } finally {
        setReview(null)
        setSaving(false)
      }
    },
    [autosave, initial, isEditing, local, router, toast]
  )

  const prepared = useMemo(
    () => prepareArticle(autosaveSnapshot, availableTags),
    [autosaveSnapshot, availableTags],
  )
  const blocked = saving || uploadingEditorImages || uploading || autosave.status === "saving-cloud"
    || autosave.status === "loading" || Boolean(autosave.recovery)
  const wordCount = content.replace(/\s/g, "").length
  const version = initial && versionTag(initial)
  const showReview = (publish: boolean) => {
    if (publish && (!prepared.title || !prepared.content)) {
      toast({ title: !prepared.title ? "请先填写文章标题" : "请先填写正文", variant: "warning" })
      return
    }
    setReview({ article: prepared, publish, version })
  }

  return (
    <div className="studio-page studio-editor">
      <div className="writer-controls">
        <Link className="writer-return" href="/dashboard/posts" aria-label="返回文章"><ArrowLeft /><span>文章</span></Link>
        <div className="writer-actions">
          <input type="file" ref={markdownInputRef} className="hidden" accept=".md,.markdown" onChange={importMarkdown} />
          <button type="button" aria-label="导入 Markdown" title="导入 Markdown"
            onClick={() => markdownInputRef.current?.click()}><Upload /><span>导入</span></button>
          <button type="button" aria-label="预览文章" title="预览文章" onClick={() => showReview(false)}
            onMouseEnter={preloadPostPreview} onFocus={preloadPostPreview}><Eye /><span>预览</span></button>
          <button type="button" aria-label="发布设置" title="封面、标签和搜索摘要" aria-controls="post-options"
            aria-expanded={optionsOpen} onClick={() => {
              setOptionsOpen(value => !value)
              if (!optionsOpen) requestAnimationFrame(() => document.getElementById("post-options")?.scrollIntoView({ block: "nearest" }))
            }}><SlidersHorizontal /><span>发布设置</span></button>
        </div>
        <div className="writer-submit">
          <Button type="button" variant="outline" onClick={() => void savePost("draft", prepared)} disabled={blocked}>
            <Save />存草稿
          </Button>
          <Button type="button" onClick={() => showReview(true)} disabled={blocked}>
            <Send />{isPublished ? "更新发布" : "发布"}
          </Button>
        </div>
      </div>
      {autosave.recovery && <PostAutosaveRecoveryBanner
        recovery={autosave.recovery} onRestore={autosave.restoreRecovery}
        onDiscard={async () => {
          if (!await autosave.discardRecovery()) {
            toast({ title: "未能丢弃草稿", description: "草稿可能已更新，请重新打开文章再确认。", variant: "warning" })
          }
        }} onKeepCurrent={autosave.keepCurrentAfterConflict} />}
      <section id="post-options" hidden={!optionsOpen} aria-label="发布设置">
        <div className="writer-options">
          <div className="writer-cover">
            <h3><ImageIcon />文章封面</h3>
            <input type="file" ref={coverInputRef} className="hidden" aria-label="选择封面文件"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={uploadCover} />
            <button type="button" className="writer-picture" onClick={() => coverInputRef.current?.click()} disabled={uploading}
              aria-label={coverImage ? "更换文章封面" : "上传文章封面"}>
              {coverImage && <SafeImage src={coverImage} alt="封面预览" fill sizes="(max-width:640px) 100vw, 280px" className="object-cover" />}
              <span>{uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}{coverImage ? "更换封面" : "上传封面"}</span>
            </button>
            {coverImage && <button type="button" className="remove-cover" aria-label="移除文章封面" onClick={() => setCoverImage("")}>
              <X />移除封面</button>}
            <Input aria-label="文章封面图片地址" placeholder="或输入图片网址" hidden={local} readOnly={local} value={coverImage}
              onChange={event => setCoverImage(event.target.value)} />
          </div>
          <TagSelector value={tags} onChange={setTags} availableTags={availableTags} loading={loadingTags} onRefresh={refreshTags} />
        </div>
        <div className="writer-options writer-search">
          <div>
            <h3><Search aria-hidden="true" /><label htmlFor="post-excerpt">搜索摘要</label>
              <small>{excerpt.trim() ? excerpt.length + " / 500" : "选填"}</small></h3>
            <textarea id="post-excerpt" rows={4} maxLength={500} value={excerpt}
              aria-describedby="excerpt-help" placeholder="留空时自动提取正文导语"
              onChange={event => setExcerpt(event.target.value)} />
            <p id="excerpt-help">清空后恢复自动提取。搜索引擎可能根据搜索词调整摘要。</p>
          </div>
          <section className="writer-search-result" aria-label="搜索预览">
            <h3>搜索预览<small>{excerpt.trim() ? "手填摘要" : "自动提取"}</small></h3>
            {optionsOpen && <SearchPreview title={prepared.title} content={prepared.content}
              excerpt={prepared.excerpt} publicId={articlePublicId} />}
          </section>
        </div>
        {allowTranslations && <div className="writer-translation">
          <Languages size={17} />英文与日文
          {postId && title === initialSnapshot.title && content === initialSnapshot.content && prepared.excerpt === (initialSnapshot.excerpt ?? "")
            ? <Link href={"/admin/posts/" + postId + "/translations"} target="_blank" rel="noopener noreferrer">管理译文 ↗</Link>
            : <p>请先保存原文，再编辑译文。</p>}
        </div>}
        {isPublished && <div className="writer-withdraw">
          <p>存草稿后，读者仍会看到上次发布的内容。</p>
          <button type="button" disabled={blocked} onClick={() => void savePost("withdraw", prepared)}>撤下</button>
        </div>}
      </section>
      <div className="writer-page">
        <div className="writer-status">
          <span>{isPublished ? "已发布" : isEditing ? "草稿" : "新文章"}</span>
          <span>{wordCount.toLocaleString("zh-CN")} 字</span>
          <PostAutosaveIndicator status={autosave.status} savedAt={autosave.savedAt} />
        </div>
        <textarea aria-label="文章标题" placeholder="文章标题" rows={1} maxLength={200} value={title}
          onChange={event => setTitle(event.target.value.replace(/\r?\n/g, " "))} />
        <Editor content={content} onChange={setContent} articlePublicId={articlePublicId}
          onUploadStateChange={setUploadingEditorImages} placeholder="在这里开始写作…" />
      </div>
      {review && <PostPreviewModal key={review.publish ? "publish" : "preview"}
        post={review.article} original={initial} saving={saving}
        onClose={() => setReview(null)}
        onPublish={review.publish ? () => {
          if (review.version !== version || !arePostAutosaveSnapshotsEqual(review.article, prepared) || blocked) {
            setReview(null)
            toast({ title: "当前内容或保存状态已变化，请重新核对。", variant: "warning" })
            return
          }
          void savePost("publish", review.article)
        } : undefined} />}
      <BackToTop hideOnDesktop={false} positionClassName="right-6" />
    </div>
  )
}

function PostAutosaveIndicator({
  status,
  savedAt,
}: {
  status: PostAutosaveStatus
  savedAt: string | null
}) {
  const time = savedAt
    ? new Date(savedAt).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null
  const states: Record<
    PostAutosaveStatus,
    { label: string; icon: typeof FilePenLine; className: string }
  > = {
    loading: {
      label: "正在检查自动保存…",
      icon: Loader2,
      className: "animate-spin",
    },
    idle: { label: "自动保存已就绪", icon: FilePenLine, className: "" },
    unsaved: { label: "有未保存更改", icon: FilePenLine, className: "" },
    "saving-local": {
      label: "正在保存…",
      icon: Loader2,
      className: "animate-spin",
    },
    "saved-local": {
      label: time ? `浏览器已暂存 ${time}` : "浏览器已暂存",
      icon: CheckCircle2,
      className: "",
    },
    "saving-cloud": {
      label: "正在保存草稿…",
      icon: Loader2,
      className: "animate-spin",
    },
    "saved-cloud": {
      label: time ? `已保存 ${time}` : "已保存",
      icon: CheckCircle2,
      className: "text-emerald-600 dark:text-emerald-400",
    },
    offline: {
      label: "当前离线，浏览器已暂存",
      icon: CloudOff,
      className: "text-amber-600 dark:text-amber-400",
    },
    conflict: {
      label: "发现需要处理的版本冲突",
      icon: AlertTriangle,
      className: "text-amber-600 dark:text-amber-400",
    },
    error: {
      label: "自动保存失败，离开前请手动保存",
      icon: AlertTriangle,
      className: "text-red-600 dark:text-red-400",
    },
  }
  const state = states[status]
  const Icon = state.icon
  const textClassName = state.className === "animate-spin" ? "" : state.className

  return (
    <div
      className={`flex items-center gap-1.5 px-1 text-xs text-neutral-500 ${textClassName}`}
      role="status"
      aria-live="polite"
    >
      <Icon className={`h-3.5 w-3.5 ${state.className}`} aria-hidden="true" />
      <span>{state.label}</span>
    </div>
  )
}

function PostAutosaveRecoveryBanner({
  recovery,
  onRestore,
  onDiscard,
  onKeepCurrent,
}: {
  recovery: PostAutosaveRecovery
  onRestore: () => void
  onDiscard: () => void
  onKeepCurrent: () => void
}) {
  const isTabConflict = recovery.conflictCode === "AUTOSAVE_CONFLICT"
  const isPostConflict = recovery.conflictCode === "POST_VERSION_CONFLICT"

  return (
    <div
      className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex min-w-0 gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            {isPostConflict
              ? "文章已在其他位置更新"
              : isTabConflict
                ? "另一个标签页保存了新版本"
                : "发现比当前页面更新的自动保存内容"}
          </p>
          <p className="mt-1 text-sm opacity-80">
            {isPostConflict
              ? "请重新加载文章，基于最新版本继续编辑。"
              : isTabConflict
                ? "请选择载入另一标签页的版本，或保留当前内容并在下一次同步时覆盖工作副本。"
                : "恢复后可继续编辑这份修订。丢弃后只保留当前页面内容。"}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {isPostConflict ? (
          <Button type="button" size="sm" onClick={() => window.location.reload()}>
            重新加载
          </Button>
        ) : isTabConflict ? (
          <>
            <Button type="button" size="sm" variant="outline" onClick={onKeepCurrent}>
              保留当前内容
            </Button>
            <Button type="button" size="sm" onClick={onRestore}>
              载入新版本
            </Button>
          </>
        ) : (
          <>
            <Button type="button" size="sm" variant="outline" onClick={onDiscard}>
              丢弃自动保存
            </Button>
            <Button type="button" size="sm" onClick={onRestore}>
              恢复内容
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
