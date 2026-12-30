import "server-only"

import { submitReaderBuild, type ReaderBuildResult } from "./reader-deploy-hook"

export type { ReaderBuildResult }

// The content transaction is already committed. Report a failed deployment
// separately so that an editor never has to repeat the write.
export async function requestReaderBuild(): Promise<ReaderBuildResult | undefined> {
  const hook = process.env.READER_DEPLOY_HOOK_URL?.trim()
  if (hook) return submitReaderBuild(hook)
}
