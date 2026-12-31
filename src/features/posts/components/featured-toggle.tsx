'use client'

import { Loader2, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toggleFeaturedStatus } from '@/features/posts/actions'
import { useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/errors'
import { showReaderBuildNotice } from '@/features/admin/reader-build-notice'

export function FeaturedToggle({ id, isFeatured, title }: { id: string; isFeatured: boolean; title?: string }) {
  const [loading, setLoading] = useState(false)
  const [featured, setFeatured] = useState(isFeatured)
  const { toast } = useToast()

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault() // Prevent navigation
    e.stopPropagation()

    setLoading(true)
    try {
      const result = await toggleFeaturedStatus(id, featured)
      if (result.error) throw new Error(result.error)

      setFeatured(!featured)
      toast({
        title: !featured ? "已设为精选" : "已取消精选",
        description: !featured ? "文章将显示精选标记。" : "文章的精选标记已移除。",
      })
      showReaderBuildNotice(result.readerBuild)
    } catch (error: unknown) {
      toast({
        title: "操作失败",
        description: getErrorMessage(error, '无法更新精选状态'),
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleToggle}
      disabled={loading}
      aria-label={(featured ? "取消精选文章" : "设为精选文章") + (title ? "《" + title + "》" : "")}
      className={title ? cn("studio-feature", featured && "is-featured") : cn(
        "w-10 h-10 rounded-full bg-white/90 dark:bg-black/90 backdrop-blur-md flex items-center justify-center shadow-sm hover:scale-110 transition-transform",
        featured ? "text-amber-500" : "text-neutral-400 hover:text-amber-500"
      )}
      title={featured ? "取消精选" : "设为精选"}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <Star className={cn("w-4 h-4", featured && "fill-current")} />
      )}
    </button>
  )
}
