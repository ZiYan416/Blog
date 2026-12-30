"use client"

import { useEffect } from "react"

// A dashboard Link changes routes without firing the browser's beforeunload event.
export function useUnsavedForm(changed: boolean) {
  useEffect(() => {
    if (!changed) return
    const leave = (event: BeforeUnloadEvent) => event.preventDefault()
    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null
      if (!link || link.target === "_blank" || link.origin !== location.origin || link.href === location.href) return
      if (!window.confirm("还有未保存的修改。放弃修改并离开吗？")) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", leave)
    document.addEventListener("click", navigate, true)
    return () => {
      window.removeEventListener("beforeunload", leave)
      document.removeEventListener("click", navigate, true)
    }
  }, [changed])
}
