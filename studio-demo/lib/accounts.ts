import { randomUUID } from "node:crypto"
import { statSync } from "node:fs"
import type { ManagedUser } from "../../src/lib/admin-data"
import { folder, type DemoComment, type DemoStore } from "./store"

export const authorId = "author"
export const visitorId = (comment: DemoComment) => comment.user_id ?? "visitor"

function newAccount(id: string, created_at: string): Omit<ManagedUser, "comment_count"> {
  return {
    id, display_name: null, email: null, bio: null, website: null, avatar_url: null, is_admin: false,
    created_at, updated_at: created_at,
  }
}

// Existing workspaces have a single unnamed commenter and no explicit account table.
export function accounts(db: DemoStore) {
  if (db.accounts) return db.accounts
  const author = newAccount(authorId, statSync(folder).birthtime.toISOString())
  db.accounts = [{
    ...author, display_name: "Suzi Jay", is_admin: true, website: db.defaults.links.home,
    bio: db.defaults.zh.byline,
  }]
  const first = db.comments.at(-1)
  if (first) db.accounts.push(newAccount("visitor", first.created_at))
  return db.accounts
}

export function guestAccount(db: DemoStore, id: string | undefined, created: string) {
  const rows = accounts(db)
  const existing = rows.find(account => account.id === id && account.id !== authorId)
  if (existing) return existing
  const account = newAccount(randomUUID(), created)
  rows.push(account)
  return account
}

export function managedUsers(db: DemoStore): ManagedUser[] {
  const counts = new Map<string, number>()
  for (const entry of db.comments) {
    const id = visitorId(entry)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return accounts(db).map(user => ({ ...user, comment_count: counts.get(user.id) ?? 0 }))
}
