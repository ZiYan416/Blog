import { diffLines } from "diff"
import type { PostAutosaveSnapshot } from "./autosave-model"

export function compareArticle(old: PostAutosaveSnapshot, post: PostAutosaveSnapshot) {
  // Publication normalizes outer whitespace. Keep indentation inside the article intact.
  const before = old.content.trim().replaceAll("\r\n", "\n")
  const after = post.content.trim().replaceAll("\r\n", "\n")
  const bodyChanged = before !== after
  const lines = bodyChanged ? diffLines(before, after, { timeout: 150 }) : []
  const fields = [
    ["标题", old.title, post.title],
    ["标签", [...old.tags].sort().join("、"), [...post.tags].sort().join("、")],
    ["链接别名", old.slug, post.slug],
  ].filter(([, left, right]) => left !== right)
  const coverChanged = old.coverImage !== post.coverImage
  return { fields, lines, coverChanged, bodyChanged }
}
