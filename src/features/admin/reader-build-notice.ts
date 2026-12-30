"use client"

import { toast } from "@/hooks/use-toast"
import type { ReaderBuildResult } from "@/server/reader-build"

export function showReaderBuildNotice(result?: ReaderBuildResult) {
  if (!result) return
  if (result.status === "accepted") {
    toast({
      title: "已提交新版重建请求",
      description: "构建完成后，新版才会更新。",
    })
    return
  }
  toast({
    title: "新版可能仍显示旧内容",
    description: `${result.reason}。请检查部署记录，必要时在管理后台点击「重建新版」。`,
    variant: "warning",
    duration: 12000,
  })
}
