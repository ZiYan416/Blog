import { z } from 'zod'
import { sectionSchema } from '../../../src/features/sections/model.ts'
import { createPublicClient } from '../../../src/lib/supabase/public.ts'
import type { createMedia } from './images.ts'
import type { createFavicons } from './favicons.ts'
import type { ReaderPost } from './content.ts'

type Media = Awaited<ReturnType<typeof createMedia>>
type Icons = Awaited<ReturnType<typeof createFavicons>>
export type Picture = NonNullable<ReaderPost['cover']> & { caption: string; post?: number }
export type Note = { id:string; sample?:boolean; date:string; text:string; images:Picture[]; post?:number }
export type Album = { id:string; sample?:boolean; date:string; title:string; images:Picture[] }
export type Friend = { id:string; sample?:boolean; title:string; url:string; description:string; icon?:string }
export type Sections = { notes:Note[]; gallery:Album[]; friends:Friend[] }

const published = z.object({
  id: z.uuid(), content: sectionSchema, published_at: z.iso.datetime({ offset:true }),
})

export async function readSections(media: Media, icons: Icons): Promise<Sections> {
  const sections: Sections = { notes: [], gallery: [], friends: [] }
  if (process.env.READER_SECTIONS_ENABLED !== 'true') return sections
  const client = createPublicClient()
  const limit = 200
  let offset = 0
  while (true) {
    const { data, error, count } = await client.rpc('list_published_sections', {}, { count:'exact' })
      .order('published_at', { ascending:false }).order('id')
      .range(offset, offset + limit - 1)
    if (error) throw new Error('读取公开栏目失败：' + error.message)
    for (const { id, content } of published.array().parse(data)) {
      if (content.kind === 'friends') {
        const { url, title, description } = content
        sections.friends.push({ id, title, url, description, icon: await icons.localize(new URL(url).hostname) })
        continue
      }
      const images: Picture[] = []
      for (const { url, caption } of content.images) {
        try {
          images.push({ ...await media.localizePhoto(url), caption })
        } catch (cause) {
          throw new Error('构建栏目图片失败：' + id + '，第 ' + (images.length + 1) + ' 张', { cause })
        }
      }
      const date = content.date
      if (content.kind === 'gallery') sections.gallery.push({ id, date, title: content.title, images })
      else sections.notes.push({ id, date, text: content.text, images })
    }
    offset += data.length
    if (offset === count) break
    if (!data.length || count === null || offset > count) throw new Error('公开栏目列表读取不完整')
  }
  for (const list of [sections.notes, sections.gallery]) list.sort((a, b) => b.date.localeCompare(a.date))
  return sections
}

// Only invoked by the explicit loopback preview build. Never create sample records in Supabase.
export function sampleSections(posts: ReaderPost[], imageHost: string): Sections {
  const notes: Note[] = []
  const gallery: Album[] = []
  const dated = (post: ReaderPost) => new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
  }).format(new Date(post.created_at))
  const picture = (post: ReaderPost): Picture[] => post.cover ? [{
    ...post.cover, thumbnail:post.cover.src, caption:post.title, post:post.public_id,
  }] : []
  for (const post of posts.filter(item => item.excerpt.length && !/[|\\]/.test(item.excerpt)).slice(0,4)) {
    const excerpt = post.excerpt.trim()
    const sentence = excerpt.match(/^.{24,90}?[。！？]/u)?.[0]
    notes.push({
      id:String(post.public_id), date:dated(post), post:post.public_id,
      text:sentence ?? excerpt, images:notes.length === 0 ? picture(post) : [],
    })
  }
  const covers = posts.filter(post => post.cover)
  for (const [start, end] of [[0,5],[5,9]]) {
    const group = covers.slice(start,end)
    if (group.length) gallery.push({
      id:String(group[0].public_id), title:'', date:dated(group[0]), images:group.flatMap(picture),
    })
  }
  return { notes, gallery, friends: [
    { id:'home', title:'Suzi Jay', url:'https://suzijay.com/', description:'', icon:'/suzi-jay.svg' },
    { id:'images', title:'', url:imageHost + '/', description:'' },
    { id:'status', title:'', url:'https://status.lunalbl.com/', description:'' },
  ] }
}
