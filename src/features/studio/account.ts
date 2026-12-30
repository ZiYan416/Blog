import { z } from "zod"
import { secureUrl } from "@/features/sections/model"
import type { ManagedUser } from "@/lib/admin-data"

const optionalWebsite = z.union([z.literal(""), secureUrl], { error: "请填写完整的 HTTPS 网址。" })
export const profileUpdate = z.object({
  display_name: z.string().trim().max(60, "昵称最多 60 字"),
  bio: z.string().trim().max(500, "简介最多 500 字"),
  website: optionalWebsite,
  avatar_url: optionalWebsite,
  updated_at: z.iso.datetime({ offset: true }).nullable(),
}).strict()
export function accountName(user: Pick<ManagedUser, "display_name" | "email" | "id">) {
  return user.display_name?.trim() || user.email?.split("@")[0] || (user.id === "author" ? "作者" : "访客 · " + user.id.slice(0, 5))
}
