"use client"

import { useState } from "react"
import { Link as LinkIcon } from "lucide-react"
import { cn } from "@/lib/utils"

// The standalone editor only looks up draft links in its bundled icons.
const localIcons = process.env.NEXT_PUBLIC_LOCAL_LINK_ICONS?.split(",")

interface LinkFaviconProps {
  href: string
  className?: string
}

export function getLinkFaviconUrl(href: string) {
  if (href.startsWith("/") && !href.startsWith("//")) return "/icon.svg"

  try {
    const url = new URL(href.startsWith("//") ? `https:${href}` : href)
    if (!["http:", "https:"].includes(url.protocol)) return null
    if (localIcons) return localIcons.includes(url.hostname) ? "/link-icons/" + url.hostname + ".png" : null

    return `https://api.freejk.com/gongju/favicon/?url=${encodeURIComponent(url.origin)}`
  } catch {
    return null
  }
}

export function LinkFavicon({ href, className }: LinkFaviconProps) {
  const faviconUrl = getLinkFaviconUrl(href)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const failed = !faviconUrl || failedUrl === faviconUrl
  if (localIcons && failed) return null

  return (
    <span
      className={cn("link-favicon", className)}
      contentEditable={false}
      data-copy-exclude="true"
      aria-hidden="true"
    >
      {faviconUrl && loadedUrl === faviconUrl ? null : (
        <LinkIcon className="link-favicon__fallback" />
      )}
      {!failed ? (
        // Favicons are small remote assets with unknown intrinsic dimensions.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={faviconUrl}
          alt=""
          className="link-favicon__image"
          data-loaded={loadedUrl === faviconUrl}
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedUrl(faviconUrl)}
          onError={() => setFailedUrl(faviconUrl)}
        />
      ) : null}
    </span>
  )
}
