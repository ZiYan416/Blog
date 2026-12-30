"use client"

import { useState } from "react"
import { Languages } from "lucide-react"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { backfillPost, finishBackfill } from "@/features/admin/translation-backfill-action"
import { showReaderBuildNotice } from "@/features/admin/reader-build-notice"

export function TranslationBackfill({ postIds }: { postIds: string[] }) {
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState("")
  const [failure, setFailure] = useState("")

  async function run() {
    setRunning(true)
    setFailure("")
    let published = 0
    let issue = ""
    let rebuild = ""
    for (const [index, id] of postIds.entries()) {
      setMessage(`正在检查第 ${index + 1} / ${postIds.length} 篇，已发布 ${published} 份译文。`)
      try {
        const result = await backfillPost(id)
        published += result.published
        if (result.errors.length) {
          issue = result.errors.join(" ")
          break
        }
      } catch {
        issue = "无法确认本篇结果，请检查登录状态和翻译服务配置。"
        break
      }
    }
    if (published) {
      setMessage(`已发布 ${published} 份译文，正在请求重建新版…`)
      try {
        const result = await finishBackfill()
        if (result) showReaderBuildNotice(result)
        else rebuild = "请手动重建新版。"
      } catch {
        rebuild = "无法确认重建请求，请检查部署记录。"
      }
    }
    setMessage(`${issue ? "补译已暂停" : "检查完成"}，本次已发布 ${published} 份译文。${rebuild}`)
    setFailure(issue)
    setRunning(false)
  }

  return (
    <AlertDialog onOpenChange={open => {
      if (open) {
        setMessage("")
        setFailure("")
      }
    }}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="rounded-full"><Languages />补译旧文</Button>
      </AlertDialogTrigger>
      <AlertDialogContent onEscapeKeyDown={event => { if (running) event.preventDefault() }}>
        <AlertDialogHeader>
          <AlertDialogTitle>补译并发布旧文</AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            逐篇检查 {postIds.length} 篇已公开文章，跳过人工译文和当前版本的机器译文。
            缺少译文或机器译文过期时，会把原文发送给微软，消耗翻译额度，并自动发布标注为机器翻译的英文、日文译文。
            手动撤回的译文也会重新补齐。请保持此页打开。
          </AlertDialogDescription>
        </AlertDialogHeader>
        {message && <p className="text-sm" role="status">{message}</p>}
        {failure && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{failure}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={running}>{message ? "关闭" : "取消"}</AlertDialogCancel>
          {(!message || failure || running) && (
            <Button disabled={running} onClick={run}>
              {running ? "正在补译…" : failure ? "继续补译" : "确认补译并发布"}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
