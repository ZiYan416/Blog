import { blogTitle } from "@/features/reader/titles"

export const metadata = {
  title: { absolute: `管理后台 · ${blogTitle.zh}` },
  robots: { index: false, follow: false },
}

export { StudioLayout as default } from "@/features/studio/guard"
