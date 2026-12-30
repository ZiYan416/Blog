import { studioSession } from "@/features/studio/guard"
import { listManagedSections } from "@/server/repositories/sections"
import { SectionEditor } from "@/features/sections/section-editor"
import { changeSection } from "@/features/sections/actions"
import { sectionKind, sectionNames } from "@/features/sections/model"

export default async function SectionsPage({ searchParams }: { searchParams: Promise<{ kind?: string; id?: string }> }) {
  const { db } = await studioSession()
  const { kind: key, id } = await searchParams
  const kind = sectionKind(key)
  const enabled = process.env.READER_SECTIONS_ENABLED === "true"
  const entries = enabled ? await listManagedSections(db) : []
  return (
    <section className="studio-page">
      <header className="studio-heading"><h1>{sectionNames[kind]}</h1></header>
      {enabled ? <SectionEditor key={kind + id} kind={kind} entryId={id} initial={entries} action={changeSection} /> : (
        <p>栏目管理尚未启用。请先安装栏目与站点设置迁移，再在后台和阅读站开启 READER_SECTIONS_ENABLED。</p>
      )}
    </section>
  )
}
