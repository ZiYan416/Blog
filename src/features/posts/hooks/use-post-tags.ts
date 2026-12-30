"use client"

import { useCallback, useEffect, useState } from "react"

export function usePostTags(load: () => Promise<string[]>) {
  const [availableTags, setAvailableTags] = useState<string[]>([])
  const [loadingTags, setLoadingTags] = useState(false)

  const refreshTags = useCallback(async () => {
    setLoadingTags(true)
    try {
      setAvailableTags(await load())
    } catch (error) {
      console.error("Error fetching tags:", error)
    } finally {
      setLoadingTags(false)
    }
  }, [load])

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshTags(), 0)
    return () => window.clearTimeout(timer)
  }, [refreshTags])

  return { availableTags, loadingTags, refreshTags }
}
