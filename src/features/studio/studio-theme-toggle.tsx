"use client"

import { Sun, Moon } from "lucide-react"

export function StudioThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement
    const dark = root.classList.toggle("dark")
    root.style.colorScheme = dark ? "dark" : "light"
    try {
      localStorage.setItem("suzi:theme", dark ? "night" : "day")
    } catch {
      // The page can still switch themes when storage is disabled.
    }
  }
  return (
    <button type="button" onClick={toggleTheme} aria-label="切换日夜模式">
      <Sun className="hidden dark:block" size={19} /><Moon className="dark:hidden" size={19} />
    </button>
  )
}
