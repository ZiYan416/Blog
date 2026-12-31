export type ReaderBuildResult =
  | { status: "accepted" | "existing" }
  | { status: "failed"; reason: string }

// Never include the hook URL, the provider response body or a raw network error.
export async function submitReaderBuild(hook: string): Promise<ReaderBuildResult> {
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
    if (response.status === 304) return { status: "existing" }
    if (!response.ok) {
      return { status: "failed", reason: `部署服务返回 HTTP ${response.status}` }
    }
    return { status: "accepted" }
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError"
    return { status: "failed", reason: timeout ? "部署服务响应超时" : "无法确认部署服务已收到请求" }
  }
}
