import "server-only"

export type ReaderBuildResult =
  | { status: "accepted" }
  | { status: "failed"; reason: string }

// The content transaction is already committed. A hook failure must never
// cause the editor to retry that transaction or expose the secret hook URL.
export async function requestReaderBuild(): Promise<ReaderBuildResult | undefined> {
  const hook = process.env.READER_DEPLOY_HOOK_URL?.trim()
  if (!hook) return

  const url = URL.parse(hook)
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    return { status: "failed", reason: "部署钩子配置无效" }
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) {
      return { status: "failed", reason: `部署服务返回 HTTP ${response.status}` }
    }
    return { status: "accepted" }
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError"
    return { status: "failed", reason: timeout ? "部署服务响应超时" : "无法确认部署服务已收到请求" }
  }
}
