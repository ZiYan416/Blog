import { submitReaderBuild } from "../src/server/reader-deploy-hook"

// Pages pulls master itself. No build artifacts, repository credentials or
// post content are included in the request from Vercel.
if (process.env.READER_DEPLOY_ON_BUILD === "true" &&
    process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_COMMIT_REF === "master") {
  const hook = process.env.READER_DEPLOY_HOOK_URL?.trim()
  if (!hook) throw new Error("已开启阅读站自动构建，请设置 READER_DEPLOY_HOOK_URL")

  const result = await submitReaderBuild(hook)
  if (result.status === "failed") throw new Error("阅读站重建请求失败：" + result.reason)
  console.log(result.status === "existing" ? "Pages 已收到此提交的部署请求。" : "已提交阅读站代码部署请求。")
}
