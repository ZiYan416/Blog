import type { Element, Root } from 'hast'
import { toText } from 'hast-util-to-text'

export const localHosts = new Set(['www.lunalbl.com', 'lunalbl.com', 'blog.suzijay.com'])
const blocks = new Set(['p', 'li', 'td', 'th', 'dd', 'dt', 'div', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])

function hasMediaOrCode(node: Element): boolean {
  return node.children.some(child => child.type === 'element' &&
    (['img', 'code', 'pre'].includes(child.tagName) || hasMediaOrCode(child)))
}

function externalSite(node: Element) {
  const href = node.properties.href
  if (typeof href !== 'string' || !/^(?:https?:)?\/\//i.test(href)) return
  const url = URL.parse(href, 'https://blog.suzijay.com')
  if (url && !localHosts.has(url.hostname) && !url.username && !url.password) return url.hostname
}

// A paragraph, list item or table cell shares icons across nested bold and italic text.
export function visitReadingLinks(root: Root, visit: (node: Element, iconHost?: string) => void) {
  function walk(parent: Root | Element, seen: Set<string> | null) {
    for (const node of parent.children) {
      if (node.type !== 'element') continue
      const tag = node.tagName
      if (tag === 'a') {
        const host = externalSite(node)
        if (seen && host && !seen.has(host) && !hasMediaOrCode(node) && toText(node).trim()) {
          seen.add(host)
          visit(node, host)
        } else visit(node)
      } else if (!seen || tag === 'pre' || tag === 'code') walk(node, null)
      else walk(node, blocks.has(tag) ? new Set() : seen)
    }
  }
  walk(root, new Set())
}
