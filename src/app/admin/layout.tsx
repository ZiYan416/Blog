import { blogTitle } from "@/features/reader/titles"

export const metadata = {
  title: { absolute: `写作与管理 · ${blogTitle.zh}` },
  robots: { index: false, follow: false },
}

export { StudioLayout as default } from "@/features/studio/guard"
