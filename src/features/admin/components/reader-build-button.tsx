"use client"

import { useTransition } from "react"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { retryReaderBuild } from "@/features/admin/reader-build-action"
import { showReaderBuildNotice } from "@/features/admin/reader-build-notice"
import { toast } from "@/hooks/use-toast"

export function ReaderBuildButton() {
  const [pending, startTransition] = useTransition()

  function rebuild() {
    startTransition(async () => {
      try {
        const result = await retryReaderBuild()
        if (result) showReaderBuildNotice(result)
        else toast.warning("未配置新版部署钩子")
      } catch {
        toast.warning("无法确认重建请求，请检查登录状态和部署记录。")
      }
    })
  }

  return (
    <Button variant="outline" className="rounded-full" disabled={pending} onClick={rebuild}>
      <RefreshCw className={pending ? "animate-spin" : undefined} />
      {pending ? "正在提交" : "重建新版"}
    </Button>
  )
}
