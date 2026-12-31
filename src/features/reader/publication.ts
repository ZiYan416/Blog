import type { SiteSettings } from '../studio/settings'

export interface ReaderCard {
  public_id: number
  slug: string
  title: string
  excerpt: string
  cover: { src: string; thumbnail: string; width?: number; height?: number } | null
  created_at: string
  updated_at: string
  featured: boolean
  archived?: boolean
  machineTranslated?: boolean
  tags: { name: string; slug: string }[]
}

export interface ReaderPost extends ReaderCard {
  html: string
  headings: { id: string; text: string; depth: number }[]
  text: string
}

export type Picture = NonNullable<ReaderPost['cover']> & { caption: string; post?: number }
export type Note = { id:string; sample?:boolean; date:string; text:string; images:Picture[]; post?:number }
export type Album = { id:string; sample?:boolean; date:string; title:string; images:Picture[] }
export type Friend = { id:string; sample?:boolean; title:string; url:string; description:string; icon?:string }
export type Sections = { notes:Note[]; gallery:Album[]; friends:Friend[] }

export type Publication = {
  config: {
    site: string; classic: string; imageHost: string; views: boolean
    fonts: string[]; search: string; searches: Record<'en' | 'ja', string>
    enabled: boolean; preview: boolean; settings: SiteSettings; studio: string
  }
  posts: (ReaderCard | ReaderPost)[]
  sections: Sections
  translations: Record<'en' | 'ja', (ReaderCard | ReaderPost)[]>
}
