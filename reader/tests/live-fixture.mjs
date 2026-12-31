import { defaultSiteSettings } from '../../src/features/studio/settings.ts'

// In-memory publication for renderer and browser tests. Never copied to dist.
export function fixture() {
  const imageHost = 'https://img.suzijay.com'
  const active = {
    public_id: 100001, slug: 'note-one', title: '一篇公开文章', excerpt: '文章摘要',
    cover: null, created_at: '2026-01-02T00:00:00Z', updated_at: '2026-01-02T00:00:00Z',
    featured: false, archived: false, tags: [{ name: '开发', slug: 'dev' }],
    headings: [{ id: 'intro', text: '开头', depth: 2 }],
    text: '公开正文', html: '<h2 id="intro">开头</h2><p>公开正文 <a href="https://example.org/" target="_blank">站外</a></p><pre><code>123</code></pre>',
  }
  const picture = { src: '/moon.webp', thumbnail: '/moon.webp', width: 320, height: 320, caption: '月色' }
  return {
    config: {
      site: 'https://reader.test', classic: 'https://classic.test', imageHost,
      views: true, enabled: true, preview: false, studio: '', settings: defaultSiteSettings(imageHost),
      fonts: ['/fonts/navigation.woff2', '/fonts/reading.woff2'],
      search: '/search-index/zh.json', searches: { en: '/search-index/en.json', ja: '/search-index/ja.json' },
    },
    posts: [active, {
      ...active, public_id: 100002, slug: 'older', title: '一篇旧文', archived: true,
      html: '<p>旧文正文</p>', text: '旧文正文', headings: [], tags: [{ name: '旧文', slug: 'older' }],
    }],
    translations: { en: [{ ...active, title: 'An article', html: '<p>Content in English</p>', machineTranslated: true }], ja: [] },
    sections: {
      notes: [{ id: 'one', date: '2026-01-02', text: '一则随笔', images: [] }],
      gallery: [{ id: 'two', date: '2026-01-01', title: '月亮', images: [picture] }],
      friends: [{ id: 'three', title: '示例链接', url: 'https://example.org/', description: '网站简介' }],
    },
  }
}
