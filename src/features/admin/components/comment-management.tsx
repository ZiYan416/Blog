"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowUpRight, Check, Clock3, Inbox, Trash2, UserRound } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { getPostPath } from "@/features/posts/post-path"
import { toast } from "@/hooks/use-toast"
import { accountName } from "@/features/studio/account"
import { SafeImage } from "@/components/ui/safe-image"
import "./moderation.css"

interface Comment {
  id: string
  content: string
  parent_id: string | null
  approved: boolean
  created_at: string
  user: {
    id: string
    display_name: string | null
    avatar_url: string | null
    email: string | null
  }
  post: {
    id: string
    title: string
    public_id: number
  } | null
}

interface CommentManagementProps {
  initialComments: Comment[]
  guestbookUrl: string
  reader?: string
}

export function CommentManagement({ initialComments, guestbookUrl, reader = "" }: CommentManagementProps) {
  const router = useRouter()
  const [comments, setComments] = useState(initialComments)
  const [loading, setLoading] = useState<string | null>(null)
  const [commentToDelete, setCommentToDelete] = useState<Comment | null>(null)

  const [source, setSource] = useState("all")
  const [tab, setTab] = useState<"待审核" | "已批准" | "全部">("待审核")
  const visible = comments.filter(row => {
    if (source === "all") return true
    if (source === "posts") return !!row.post
    if (source === "friends") return !row.post && row.content.startsWith("[友链申请]\n")
    return !row.post
  })
  const pending = visible.filter(row => !row.approved)
  const lists = { 待审核: pending, 已批准: visible.filter(row => row.approved), 全部: visible }
  const byId = new Map(comments.map(row => [row.id, row]))

  async function moderate(comment: Comment, remove: boolean) {
    if (loading) return
    setLoading(comment.id)
    try {
      const result = await fetch("/api/admin/comments/" + comment.id, { method: remove ? "DELETE" : "PATCH" })
      if (!result.ok) {
        const resultBody = await result.json()
        throw new Error(resultBody.error || "操作失败，请重试。")
      }
      if (remove) {
        const removed = new Set([comment.id])
        for (const row of comments.toReversed()) {
          if (row.parent_id && removed.has(row.parent_id)) removed.add(row.id)
        }
        setComments(rows => rows.filter(row => !removed.has(row.id)))
        setCommentToDelete(null)
        toast.success("评论已删除")
      } else {
        setComments(rows => rows.map(item => item.id === comment.id ? { ...item, approved: true } : item))
        toast.success("评论已批准")
      }
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "操作失败，请重试。")
    } finally {
      setLoading(null)
    }
  }

  return <div className="moderation">
    <div className="studio-library">
      <div className="studio-tabs">
        {Object.entries(lists).map(([name, rows]) =>
          <button key={name} type="button" onClick={() => setTab(name as keyof typeof lists)} aria-pressed={name === tab}>
            {name} {rows.length}
          </button>)}
      </div>
      <label>来源
        <select value={source} onChange={e => setSource(e.target.value)}>
          <option value="all">全部来源</option>
          <option value="posts">文章评论</option>
          <option value="guestbook">留言簿</option>
          <option value="friends">友链申请</option>
        </select>
      </label>
    </div>
    {!lists[tab].length && <p className="studio-empty">
      <Inbox size={17} />{tab === "待审核" ? "没有待审核的留言。" : "这里还没有留言。"}
    </p>}
    {lists[tab].map(comment => {
      const parent = comment.parent_id && byId.get(comment.parent_id)
      return <article className="moderation-line" key={comment.id}>
        <span className="member-avatar" aria-hidden="true">
          {comment.user.avatar_url ? <SafeImage src={comment.user.avatar_url} alt="" height={96} width={96} /> :
            comment.user.display_name?.trim() ? Array.from(comment.user.display_name.trim())[0] : <UserRound />}
        </span>
        <div>
          <header>
            <strong>{accountName(comment.user)}</strong>
            <span>{comment.user.email}</span>
            <small data-approved={comment.approved}>{comment.approved ? "已批准" : "待审核"}</small>
          </header>
          {parent && <blockquote>回复 {accountName(parent.user)}　{parent.content}</blockquote>}
          <p>{comment.content}</p>
          <footer>
            <time dateTime={comment.created_at}><Clock3 size={14} />
              {new Date(comment.created_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" })}
            </time>
            <Link href={comment.post ? reader + getPostPath(comment.post.public_id) : guestbookUrl}
              target="_blank" rel="noopener noreferrer">{comment.post?.title ?? "留言簿"} <ArrowUpRight size={14} /></Link>
          </footer>
        </div>
        <div className="moderation-actions">
          {!comment.approved && <Button size="sm" disabled={!!loading} onClick={() => moderate(comment,false)}><Check />批准</Button>}
          <Button size="sm" variant="ghost" disabled={!!loading} onClick={() => setCommentToDelete(comment)}><Trash2 />删除</Button>
        </div>
      </article>
    })}
    <AlertDialog open={!!commentToDelete} onOpenChange={open => {
      if (!open && !loading) setCommentToDelete(null)
    }}>
      <AlertDialogContent className="studio member-confirm">
        <AlertDialogHeader>
          <AlertDialogTitle>确认删除评论？</AlertDialogTitle>
          <AlertDialogDescription>这条评论和下面的回复都会被删除，无法撤销。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={!!loading}>取消</AlertDialogCancel>
          <AlertDialogAction data-remove="true" disabled={!!loading} onClick={event => {
            event.preventDefault()
            if (commentToDelete) void moderate(commentToDelete,true)
          }}>{loading ? "删除中…" : "确认删除"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}
