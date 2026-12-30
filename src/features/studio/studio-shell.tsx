"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  ArrowUpRight, BookOpen, ChartNoAxesCombined, Compass, Images, Inbox,
  Link2, Menu, MessagesSquare, Moon, NotebookPen, PanelLeftClose, PanelLeftOpen, Settings2, StickyNote, Sun, X,
} from "lucide-react"
import { THEME_STORAGE_KEY } from "@/features/settings/theme-init"
import "./studio.css"

const navigation = [
  [
    ["/dashboard", "工作台", Compass],
    ["/dashboard/posts", "文章", BookOpen],
    ["/dashboard/reviews", "待审稿件", Inbox],
    ["/admin/sections?kind=notes", "碎片", StickyNote],
    ["/admin/sections?kind=gallery", "相册", Images],
    ["/admin/sections?kind=friends", "友人", Link2],
    ["/dashboard/comments", "留言与评论", MessagesSquare],
  ],
  [
    ["/dashboard/settings", "站点设置", Settings2],
    ["/dashboard/stats", "访问统计", ChartNoAxesCombined],
  ],
] as const

function toggleTheme() {
  const root = document.documentElement
  const dark = root.classList.toggle("dark")
  root.style.colorScheme = dark ? "dark" : "light"
  localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light")
}

export function StudioShell({ children, reader, reviews = false, signOut }: {
  children: React.ReactNode
  reader: string | null
  reviews?: boolean
  signOut?: React.ReactNode
}) {
  const pathname = usePathname()
  const query = useSearchParams()
  const drawer = useRef<HTMLDialogElement>(null)
  const [compact, setCompact] = useState(false)
  const current = pathname === "/admin/sections" ? pathname + "?kind=" + (query.get("kind") || "notes")
    : pathname.startsWith("/admin/posts/") ? "/dashboard/posts" : pathname
  const active = navigation.flat().find(([href]) => href === current)?.[1]
  const destinations: Record<string, string> = {
    "/dashboard/posts": "/post/", "/dashboard/comments": "/guestbook/",
    "/admin/sections?kind=notes": "/notes/", "/admin/sections?kind=gallery": "/gallery/",
    "/admin/sections?kind=friends": "/friends/",
  }
  const brand = (
    <Link className="studio-brand" aria-label="Blog" href="/dashboard" onClick={() => drawer.current?.close()}>
      <svg width="30" height="30" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
        <path d="M47 5 3 49 47 93Q8 50 47 5ZM56 5 96 45Q67 46 44 67Q32 36 56 5ZM56 95 96 55Q65 58 49 77Z" />
      </svg>
      <span>Blog</span>
    </Link>
  )
  const menu = (
    <nav aria-label="后台导航">
      {navigation.map(group => (
        <div key={group[0][0]}>{group.map(([href, label, Icon]) => href === "/dashboard/reviews" && !reviews ? null : (
          <Link href={href} key={href} aria-label={label} title={label} prefetch={false} aria-current={href === current ? "page" : undefined}
            onClick={() => drawer.current?.close()}><Icon size={18} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></Link>
        ))}</div>
      ))}
    </nav>
  )

  return (
    <div className="studio">
      <div className="studio-wrap" data-compact={compact}>
        <aside className="studio-rail" id="studio-rail">
          {brand}
          {menu}
          <Link className="studio-write" aria-label="写文章" title="写文章" href="/admin/posts/new" prefetch={false}><NotebookPen size={18} /><span>写文章</span></Link>
        </aside>
        <dialog className="studio-drawer" ref={drawer} aria-label="管理导航" onClick={e => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}>
          <div><header>{brand}<button type="button" aria-label="关闭导航" onClick={() => drawer.current?.close()}><X size={21} /></button></header>{menu}</div>
        </dialog>
        <div className="studio-main">
          <header className="studio-top">
            <button className="studio-menu" type="button" aria-label="打开导航" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
            <button className="studio-collapse" type="button" aria-controls="studio-rail" aria-expanded={!compact}
              aria-label={compact ? "展开侧栏" : "收起侧栏"} onClick={() => setCompact(value => !value)}>
              {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </button>
            <div className="studio-trail">
              <Link href="/dashboard">博客管理</Link>
              {active && current !== "/dashboard" && <span>{active}</span>}
            </div>
            {reader && <a href={new URL(destinations[current] ?? "/", reader).href} target="_blank" rel="noopener noreferrer">
              打开阅读站 <ArrowUpRight size={16} aria-hidden="true" /></a>}
            {signOut}
            <button type="button" onClick={toggleTheme} aria-label="切换日夜模式">
              <Sun className="hidden dark:block" size={19} /><Moon className="dark:hidden" size={19} />
            </button>
          </header>
          <main className="studio-content">{children}</main>
        </div>
      </div>
    </div>
  )
}
