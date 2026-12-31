import { Suspense } from "react"
import type { Metadata } from "next"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import { blogTitle } from "@/features/reader/titles"
import { StudioShell } from "@/features/studio/studio-shell"
import { THEME_INIT_SCRIPT } from "@/features/settings/theme-init"
import { reader } from "../lib/origins"

export const metadata: Metadata = {
  title: "管理后台 · " + blogTitle.zh, robots: { index: false },
  icons: { icon: "/icon.svg", apple: "/blog-touch.png" },
  manifest: "/blog.webmanifest",
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN" data-scroll-behavior="smooth" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
    <body data-verification={process.env.BLOG_STUDIO_VERIFY === "1" ? "isolated" : undefined}>
      <Suspense fallback={<div className="studio" aria-busy="true" />}>
        <StudioShell reader={reader} reviews>{children}</StudioShell>
      </Suspense>
      <Toaster />
    </body>
  </html>
}
