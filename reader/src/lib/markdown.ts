import type { Element, Root } from 'hast'
import { toText } from 'hast-util-to-text'
import powershell from 'highlight.js/lib/languages/powershell'
import { common } from 'lowlight'
import rehypeHighlight from 'rehype-highlight'
import rehypeSlug from 'rehype-slug'
import rehypeStringify from 'rehype-stringify'
import { localHosts, visitReadingLinks } from '../../../src/features/posts/reading-links'
import { readingProcessor } from '../../../src/features/posts/reading'
import { normalizeMarkdownBlockBoundaries } from '../../../src/features/posts/markdown-normalization'

const processor = readingProcessor()
  .use(rehypeSlug)
  .use(rehypeHighlight, {
    aliases: { powershell: ['pwsh', 'ps1'] },
    detect: true,
    languages: { ...common, powershell },
  })
  .use(rehypeStringify)

// Monochrome marks need contrast on charcoal. A few icons have an opaque white canvas.
const inkIcons = new Set(['github.com', 'cli.github.com', 'www.nerdfonts.com'])
const blendIcons = new Set(['docs.github.com', 'chatgpt.com', 'pan.quark.cn'])
function resolveLink(node: Element, paths: ReadonlyMap<string, number>) {
  const href = node.properties.href
  if (typeof href !== 'string' || !/^(?:https?:\/\/|\/)/i.test(href)) return
  const url = URL.parse(href, 'https://blog.suzijay.com')
  if (!url) return
  if (localHosts.has(url.host)) {
    const identifier = /^\/post\/([^/]+)\/?$/.exec(url.pathname)?.[1]
    const id = identifier && paths.get(identifier)
    if (id) {
      node.properties.href = '/post/' + id + url.search + url.hash
      return
    }
    if (/^\/(?:post|tag|search)?\/?$/.test(url.pathname) || url.pathname.startsWith('/tag/')) {
      node.properties.href = url.pathname + url.search + url.hash
      return
    }
  }
  if (href.startsWith('/') && !href.startsWith('//')) return
  node.properties.target = '_blank'
  node.properties.rel = ['noopener', 'noreferrer']
}

export async function renderMarkdown(
  content: string,
  paths: ReadonlyMap<string, number>,
  localize: (src: string) => Promise<{ src: string; width?: number; height?: number }>,
  icon?: (host: string) => string | undefined | Promise<string | undefined>,
) {
  const source = normalizeMarkdownBlockBoundaries(content)
  const tree = processor.runSync(processor.parse(source))
  const headings: { id: string; text: string; depth: number }[] = []
  const images: Element[] = []
  const links = new Map<Element, string>()
  function collect(parent: Root | Element) {
    for (const [index, node] of parent.children.entries()) {
      if (node.type !== 'element') continue
      const tag = node.tagName
      // A wide table must be contained before the browser captures the new page.
      if (tag === 'table') {
        parent.children[index] = {
          type: 'element', tagName: 'div', children: [node],
          properties: { className: ['table-scroll'], tabIndex: 0 },
        }
      }
      if (tag === 't') {
        node.tagName = 'span'
        node.children.unshift({ type: 'text', value: '<T>' })
      }
      if (tag === 'img' && node.properties.src) images.push(node)
      if (tag === 'a') resolveLink(node, paths)
      if (/^h[1-6]$/.test(tag) && typeof node.properties.id === 'string' && node.properties.id) {
        headings.push({ id: node.properties.id, text: toText(node), depth: Number(node.tagName[1]) })
      }
      collect(node)
    }
  }
  collect(tree)
  if (icon) visitReadingLinks(tree, (node, host) => {
    if (host) links.set(node, host)
  })
  for (const [node, host] of links) {
    const path = await icon?.(host)
    if (!path) continue
    const className = ['link-favicon']
    if (toText(node).trim().length <= 14) className.push('compact')
    if (inkIcons.has(host)) className.push('ink')
    if (blendIcons.has(host)) className.push('blend')
    node.children.unshift({
      type: 'element', tagName: 'span', children: [],
      properties: { className, ariaHidden: 'true', style: 'background-image:url(' + path + ')' },
    })
  }
  for (const node of images) {
    const image = await localize(String(node.properties.src))
    Object.assign(node.properties, image, { loading: 'lazy', decoding: 'async' })
  }
  return {
    html: processor.stringify(tree),
    headings,
    text: toText(tree).replace(/\s+/g, ' ').trim(),
  }
}
