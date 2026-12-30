import { readdirSync } from "node:fs"
import type { NextConfig } from "next"

const config: NextConfig = {
  devIndicators: false,
  distDir: process.env.BLOG_STUDIO_VERIFY === "1" ? ".next/verify" : ".next",
  env: {
    NEXT_PUBLIC_LOCAL_LINK_ICONS: readdirSync("../reader/link-icons")
      .filter(name => name.endsWith(".png")).map(name => name.slice(0, -4)).join(","),
  },
  images: { unoptimized: true },
  experimental: { externalDir: true },
}
export default config
