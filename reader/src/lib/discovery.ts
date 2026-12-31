import { lang, locales, localPath, tagName, text, type Locale } from './i18n'
import { postPath, type ReaderSite } from './site'
import type { ReaderCard } from '../../../src/features/reader/publication'

import { authorName } from '../../../src/features/reader/titles'
export { authorName }

// Both the sitemap and the rendered head use the same publication snapshot.
// The guestbook loads conversations on demand and has no server-rendered entries.
export function directoryPaths({ posts, tags, collections, config }: ReaderSite) {
  const paths = ['/']
  if (posts.some(post => !post.archived)) paths.push('/post/')
  if (posts.some(post => post.archived)) paths.push('/archive/')
  if (tags.length) paths.push('/tag/', ...tags.map(tag => '/tag/' + tag.slug))
  if (config.enabled && !config.preview) {
    for (const key of ['notes','gallery','friends'] as const) {
      if (collections[key].length) paths.push('/' + key + '/')
    }
  }
  return paths
}

export function directoryDescription(locale: Locale, type: 'posts' | 'history' | 'tags' | 'tag', name = '') {
  const copy = {
    zh: {
      posts: '按年份浏览 Suzi Jay 的新文章、技术教程和开发笔记。',
      history: '按原发表时间查阅 Suzi Jay 的旧文，阅读归档的教程、开发记录和随笔。',
      tags: '按标签浏览 Suzi Jay 的博客，查找同一主题下的文章。',
      tag: '阅读 Suzi Jay 写的「' + name + '」相关文章，按发表时间排列。',
    },
    en: {
      posts: 'Browse recent articles, tutorials and development notes by Suzi Jay, grouped by year.',
      history: 'Read earlier tutorials, development notes and essays by Suzi Jay, grouped by their original publication date.',
      tags: 'Explore topics on Suzi Jay’s blog and find related posts by tag.',
      tag: 'Read posts by Suzi Jay about ' + name + ', ordered by publication date.',
    },
    ja: {
      posts: 'Suzi Jay の新着記事やチュートリアル、開発メモを年別に読めます。',
      history: 'Suzi Jay が過去に書いたチュートリアルや開発記録、エッセイを公開日順にまとめました。',
      tags: 'Suzi Jay のブログをタグから探して、同じ話題の記事をまとめて読めます。',
      tag: 'Suzi Jay の「' + name + '」に関する記事を公開日順にまとめました。',
    },
  }
  return copy[locale][type]
}

export function structuredData(
  { config }: ReaderSite, locale: Locale, description: string, post?: ReaderCard,
) {
  const { site, settings } = config
  const author = {
    '@type': 'Person', '@id': site + '/#author', name: authorName, url: settings.links.home,
    sameAs: ['https://github.com/ZiYan416'],
  }
  const website = {
    '@type': 'WebSite', '@id': site + '/#website', url: site + '/',
    name: text.zh.blogTitle, alternateName: [text.en.blogTitle, text.ja.blogTitle],
    inLanguage: locales.map(code => lang[code]), publisher: author,
  }
  const home = { '@context': 'https://schema.org', ...website }
  if (!post) return home

  const t = text[locale]
  const url = (path: string) => site + localPath(locale, path)
  const canonical = url(postPath(post))
  const directory = post.archived ? '/archive/' : '/post/'
  return {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'BlogPosting', '@id': canonical + '#article', url: canonical,
      headline: post.title, description, mainEntityOfPage: canonical,
      inLanguage: lang[locale], author, publisher: { '@id': author['@id'] },
      isPartOf: { '@type': 'WebSite', '@id': website['@id'], name: t.blogTitle, url: site + '/' },
      datePublished: post.created_at, dateModified: post.updated_at,
      image: post.cover ? site + post.cover.src : undefined,
      keywords: post.tags.length ? post.tags.map(tag => tagName(locale, tag.name)) : undefined,
      translationOfWork: locale !== 'zh' ? { '@id': site + postPath(post) + '#article' } : undefined,
    }, {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t.blogTitle, item: url('/') },
        { '@type': 'ListItem', position: 2, name: post.archived ? t.history : t.posts, item: url(directory) },
        { '@type': 'ListItem', position: 3, name: post.title, item: canonical },
      ],
    }],
  }
}
