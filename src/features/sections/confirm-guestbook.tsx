"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/features/auth/components/auth-provider"
import { LoginModal } from "@/features/auth/components/login-modal"
import { Button } from "@/components/ui/button"
import { submitComment } from "@/features/comments/actions"
import { guestbookDraft, type GuestbookDraft } from "./guestbook"

const labels = {
  zh: {
    email: "邮箱登录", login: "请登录后确认发送。", send: "确认发送", sending: "提交中…", pending: "已提交，审核通过后公开显示。",
    published: "留言已发布。", error: "提交失败，请检查登录状态后重试。", back: "返回留言簿",
  },
  en: {
    email: "Email sign-in", login: "Sign in to confirm your message.", send: "Send message", sending: "Sending…", pending: "Sent. Your message will be public after review.",
    published: "Your message is public.", error: "Could not send. Check your sign-in and retry.", back: "Back to guestbook",
  },
  ja: {
    email: "メールでログイン", login: "ログインしてから送信してください。", send: "送信する", sending: "送信中…", pending: "送信しました。承認後に公開されます。",
    published: "公開しました。", error: "送信に失敗しました。ログイン状態を確認して再試行してください。", back: "ゲストブックへ戻る",
  },
}

export function ConfirmGuestbook({ origin, locale }: { origin: string; locale: keyof typeof labels }) {
  const t = labels[locale]
  const { user, profile, loading } = useAuth()
  const panel = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<GuestbookDraft | null>(null)
  const [status, setStatus] = useState<"idle" | "sending" | "error" | "published" | "pending">("idle")
  useEffect(() => {
    if (!panel.current || window.parent === window || !draft) return
    const element = panel.current
    const observer = new ResizeObserver(() => {
      window.parent.postMessage({ type: "guestbook:resize", height: element.offsetHeight }, origin)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [origin, draft])
  useEffect(() => {
    if (window.parent === window) return
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent) return
      const parsed = guestbookDraft.safeParse(event.data)
      if (parsed.success) setDraft(parsed.data)
    }
    window.addEventListener("message", receive)
    window.parent.postMessage({ type: "guestbook:ready" }, origin)
    return () => window.removeEventListener("message", receive)
  }, [origin])
  useEffect(() => {
    if (user || window.parent === window || !window.BroadcastChannel) return
    const channel = new BroadcastChannel("reader-auth")
    channel.onmessage = event => {
      if (event.data === "signed-in") window.location.reload()
    }
    return () => channel.close()
  }, [user])

  async function confirm() {
    if (!user || !draft || status === "sending") return
    const form = new FormData()
    form.set("content", draft.content)
    setStatus("sending")
    try {
      const result = await submitComment("guestbook", form, draft.parentId)
      if (!result.success) return setStatus("error")
      setStatus(result.approved ? "published" : "pending")
      window.parent.postMessage({ type:"guestbook:sent", approved:result.approved }, origin)
    } catch (error) {
      console.error("留言未能提交", error)
      setStatus("error")
    }
  }

  return (
    <section ref={panel} lang={locale} className="guestbook-confirm max-w-2xl mx-auto space-y-5">
      {!draft ? <a target="_top" href={origin + (locale === "zh" ? "" : "/" + locale) + "/guestbook/"}>{t.back} →</a> : <>
        <blockquote className="whitespace-pre-wrap break-words leading-8 border-l-2 border-amber-700 pl-4 max-h-56 overflow-auto">{draft.content}</blockquote>
        {status === "published" || status === "pending" ? <p role="status">{t[status]}</p> : loading ? <p role="status">…</p> : !user ? <>
          <p className="text-sm">{t.login}</p>
          <div className="flex gap-3 flex-wrap">
            <LoginModal commentLogin locale={locale}><Button variant="outline" className="email-login">{t.email}</Button></LoginModal>
          </div>
        </> : <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="min-w-0 break-all">{profile?.display_name || user.email?.split("@")[0]}</span>
            <Button onClick={confirm} disabled={status === "sending"}>{status === "sending" ? t.sending : t.send}</Button>
          </div>
          {status === "error" && <p role="alert">{t.error}</p>}
        </>}
      </>}
    </section>
  )
}
