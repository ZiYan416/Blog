import { execFileSync, spawn } from "node:child_process"
import { createServer } from "node:net"
import { resolve } from "node:path"
const verify = process.argv.includes("--verify")
if (verify) process.env.BLOG_STUDIO_VERIFY = "1"
const { studio, reader } = await import("./lib/origins")

async function checkPort(url: string) {
  const { hostname, port } = new URL(url)
  await new Promise<void>((ok, fail) => {
    const server = createServer()
    server.once("error", fail)
    server.listen(Number(port), hostname, () => server.close(() => ok()))
  })
}

await Promise.all([checkPort(studio), checkPort(reader)])
const { prepareDemo } = await import("./lib/seed")
await prepareDemo()

// Do not forward Supabase credentials, translation keys or deployment hooks to either process.
const env: NodeJS.ProcessEnv = { NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", ASTRO_TELEMETRY_DISABLED: "1" }
if (verify) env.BLOG_STUDIO_VERIFY = "1"
for (const [key, value] of Object.entries(process.env)) {
  if (/^(path|pathext|systemroot|windir|comspec|temp|tmp|home|userprofile|appdata|localappdata|lang|term|tz|programfiles|programdata|number_of_processors|processor_architecture)$/i.test(key)) {
    env[key] = value
  }
}
const next = resolve("../node_modules/next/dist/bin/next")
const options = { env, windowsHide: true, stdio: "inherit" as const }
const nextOptions: typeof options = verify ? { ...options, env: { ...env, NODE_ENV: "production" } } : options
// Build inside .next/verify so the test browser never competes with Fast Refresh.
if (verify) execFileSync(process.execPath, [next, "build", "--webpack"], nextOptions)
const nextCommand = verify ? ["start"] : ["dev", "--webpack"]
const processes = [
  spawn(process.execPath, [next, ...nextCommand, "--hostname", "127.0.0.1", "--port", new URL(studio).port], nextOptions),
  spawn(process.execPath, [
    resolve("../node_modules/astro/bin/astro.mjs"), "dev", "--config", "astro.studio.config.mjs",
  ], { ...options, cwd: "../reader" }),
]
let stopping = false
function stop(code: number) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of processes) if (child.exitCode === null) child.kill()
}
process.on("SIGINT", () => stop(0))
process.on("SIGTERM", () => stop(0))
for (const child of processes) child.once("exit", code => stop(code ?? 1))
console.log("管理台 " + studio + "/dashboard  ·  阅读站 " + reader + "/")
