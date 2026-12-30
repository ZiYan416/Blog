"use client"

import { Button } from "@/components/ui/button"

export default function InteractionError({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-4 p-8 text-center">
      <p role="alert">互动内容加载失败，你可以关闭窗口继续阅读。</p>
      <Button onClick={reset} variant="outline">重新加载</Button>
    </div>
  )
}
