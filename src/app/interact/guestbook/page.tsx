import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { readerUrl } from "@/lib/reader-url"
import { ConfirmGuestbook } from "@/features/sections/confirm-guestbook"
import "./guestbook.css"

export const metadata: Metadata = { title: "留言簿", robots: { index: false, follow: false } }

export default async function GuestbookPage({ searchParams }: {
  searchParams: Promise<{ lang?: string | string[] }>
}) {
  const reader = readerUrl("/guestbook/")
  if (!reader || process.env.READER_SECTIONS_ENABLED !== "true") notFound()
  const { lang } = await searchParams
  const locale = lang === "en" || lang === "ja" ? lang : "zh"
  return <ConfirmGuestbook origin={new URL(reader).origin} locale={locale} />
}
