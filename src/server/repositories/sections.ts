import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/types"
import { sectionRow, type SectionRow } from "@/features/sections/model"

// Used by the editor and by image cleanup. Both must see drafts as well as live copies.
export async function listManagedSections(db: SupabaseClient<Database>) {
  const rows: SectionRow[] = []
  const size = 200
  while (true) {
    const { data, error, count } = await db.from("reader_sections")
      .select("*", { count: "exact" }).order("id").range(rows.length, rows.length + size - 1)
    if (error) throw error
    rows.push(...sectionRow.array().parse(data))
    if (rows.length === count) return rows
    if (!data.length || count === null || rows.length > count) throw new Error("栏目列表读取不完整")
  }
}
