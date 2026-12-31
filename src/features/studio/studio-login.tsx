"use client"

import Image from "next/image"
import { useState, useSyncExternalStore, type FormEvent } from "react"
import { ArrowLeft, ArrowRight, Eye, EyeOff, Github } from "lucide-react"
import { blogTitle } from "@/features/reader/titles"
import { Logo } from "@/components/ui/logo"
import { buildAuthCallbackUrl } from "@/lib/auth"
import { createClient } from "@/lib/supabase/client"
import { StudioThemeToggle } from "./studio-theme-toggle"
import moonwatcher from "../../../reader/public/moonwatcher.webp"
import "./studio.css"
import "./studio-login.css"

interface LoginProps {
  reader: string
  next: string
  denied: boolean
  failed: boolean
}

// Supabase handles the form in the browser. Do not submit or switch accounts
// before the server-rendered controls have their client event handlers.
const subscribe = () => () => {}

export function StudioLogin({ reader, next, denied, failed }: LoginProps) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false)
  const [forgot, setForgot] = useState(false)
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState<"email" | "github" | "logout" | null>(null)
  const [error, setError] = useState(failed ? "登录未完成，请重新登录。" : "")
  const [sent, setSent] = useState(false)
  const disabled = !ready || !!pending

  function changeMode(reset: boolean) {
    setForgot(reset)
    setSent(false)
    setVisible(false)
    setError("")
  }

  async function authenticate(method: "email" | "github" | "logout", values?: FormData) {
    if (pending) return
    setPending(method)
    setSent(false)
    setError("")
    const { auth } = createClient()
    const callback = (path: string) => buildAuthCallbackUrl(window.location.origin, path)
    try {
      if (method === "logout") {
        const { error } = await auth.signOut({ scope: "local" })
        if (error) throw error
        window.location.reload()
      } else if (method === "github") {
        const { error } = await auth.signInWithOAuth({
          provider: "github",
          options: { redirectTo: callback(next), scopes: "read:user user:email" },
        })
        if (error) throw error
      } else {
        const email = String(values?.get("email")).trim()
        if (forgot) {
          const { error } = await auth.resetPasswordForEmail(email, {
            redirectTo: callback("/auth/reset-password?next=" + encodeURIComponent(next)),
          })
          if (error) throw error
          setSent(true)
        } else {
          const { error } = await auth.signInWithPassword({ email, password: String(values?.get("password")) })
          if (error) throw error
          window.location.replace(next)
        }
      }
    } catch (cause) {
      const invalid = cause instanceof Error && "code" in cause && cause.code === "invalid_credentials"
      setError(invalid ? "邮箱或密码不正确。" : cause instanceof Error ? cause.message : "请求失败，请稍后重试。")
    } finally {
      setPending(null)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void authenticate("email", new FormData(event.currentTarget))
  }

  return (
    <div className="studio studio-login">
      <header>
        <a className="studio-brand" href={reader} aria-label={blogTitle.zh}>
          <Logo className="studio-mark" />Blog
        </a>
        <a className="login-return" href={reader}><ArrowLeft size={15} />返回博客</a>
        <StudioThemeToggle />
      </header>
      <main>
        <Image src={moonwatcher} alt="" className="login-illustration" unoptimized priority />
        <section aria-labelledby="login-title">
          <h1 id="login-title">{denied ? "没有管理权限" : forgot ? "找回密码" : "站长登录"}</h1>
          {denied ? <>
            <p>请切换到站长账号后再进入管理后台。</p>
            <button className="login-submit" disabled={disabled} onClick={() => authenticate("logout")}>切换账号</button>
          </> : <>
            <form method="post" onSubmit={submit}>
              <label htmlFor="studio-email">邮箱</label>
              <input id="studio-email" name="email" type="email" autoComplete="username" inputMode="email" disabled={!ready} required />
              {!forgot && <>
                <div className="login-label">
                  <label htmlFor="studio-password">密码</label>
                  <button type="button" onClick={() => changeMode(true)} disabled={disabled}>忘记密码？</button>
                </div>
                <div className="login-password">
                  <input id="studio-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" disabled={!ready} required />
                  <button type="button" disabled={!ready} aria-label={visible ? "隐藏密码" : "显示密码"} aria-pressed={visible}
                    onClick={() => setVisible(!visible)}>
                    {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </>}
              <button type="submit" className="login-submit" disabled={disabled}>
                {forgot ? pending === "email" ? "发送中…" : "发送重置邮件" : pending === "email" ? "登录中…" : "登录"}
                <ArrowRight size={17} />
              </button>
            </form>
            {forgot ?
              <button type="button" className="login-back" onClick={() => changeMode(false)} disabled={disabled}>
                <ArrowLeft size={15} />返回登录
              </button> : <>
                <div className="login-divider">或</div>
                <button type="button" className="login-github" disabled={disabled} onClick={() => authenticate("github")}>
                  <Github size={18} />{pending === "github" ? "正在前往 GitHub…" : "使用 GitHub 登录"}
                </button>
              </>}
          </>}
          <noscript><p>请启用 JavaScript 后再登录。</p></noscript>
          {sent && <p role="status">如果该邮箱已注册，请查收密码重置邮件。</p>}
          {error && <p role="alert">{error}</p>}
        </section>
      </main>
    </div>
  )
}
