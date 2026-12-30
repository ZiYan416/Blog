// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LoginModal } from "@/features/auth/components/login-modal"
import { Button } from "@/components/ui/button"
import AuthSuccessClient from "@/app/auth/success/auth-success-client"

const { signInWithOAuth } = vi.hoisted(() => ({ signInWithOAuth: vi.fn() }))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }))

const destination = "/interact/100024?panel=comments&theme=night"

describe("reader comment login", () => {
  beforeEach(() => {
    history.replaceState(null, "", destination)
    vi.stubGlobal("self", {})
  })

  afterEach(() => {
    cleanup()
    history.replaceState(null, "", "/")
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    signInWithOAuth.mockReset()
  })

  it("starts GitHub OAuth in a top-level window and keeps the article open", async () => {
    const popup = { opener: window, location: { replace: vi.fn() } }
    vi.stubGlobal("open", vi.fn(() => popup))
    signInWithOAuth.mockResolvedValue({ data: { url: "https://example.com/oauth" }, error: null })
    render(<LoginModal commentLogin><Button>邮箱登录</Button></LoginModal>)
    await userEvent.click(screen.getByRole("button", { name: "用 GitHub 登录后留言" }))

    expect(popup.opener).toBeNull()
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "github",
      options: expect.objectContaining({
        skipBrowserRedirect: true,
        redirectTo: location.origin + "/auth/callback?next=" + encodeURIComponent(destination),
      }),
    })
    expect(popup.location.replace).toHaveBeenCalledWith("https://example.com/oauth")
    expect(screen.getByRole("button", { name: "邮箱登录" })).toBeTruthy()
  })

  it("keeps email sign-in usable when a browser blocks the OAuth window", async () => {
    vi.stubGlobal("open", vi.fn(() => null))
    render(<LoginModal commentLogin><Button>邮箱登录</Button></LoginModal>)
    await userEvent.click(screen.getByRole("button", { name: "用 GitHub 登录后留言" }))
    expect(screen.getByRole("alert").textContent).toContain("阻止")
    expect(signInWithOAuth).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "邮箱登录" }))
    expect(screen.getByLabelText("邮箱地址")).toBeTruthy()
  })

  it("signals only the session refresh to the comments and closes the login window", () => {
    const postMessage = vi.fn()
    vi.stubGlobal("BroadcastChannel", class {
      postMessage = postMessage
      close = vi.fn()
    })
    vi.stubGlobal("close", vi.fn())
    render(<AuthSuccessClient displayName="Reader" redirectTo={destination} />)
    expect(postMessage).toHaveBeenCalledWith("signed-in")
    expect(window.close).toHaveBeenCalledOnce()
  })
})
