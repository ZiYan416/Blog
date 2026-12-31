import { z } from 'zod'
import { sectionSchema } from '../sections/model'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const publishedRow = z.object({
  public_id: z.int().min(100000).max(2147483647),
  slug,
  title: z.string().min(1),
  content: z.string(),
  excerpt: z.string().nullable(),
  cover_image: z.string().trim().nullable(),
  published: z.literal(true),
  featured: z.boolean(),
  archived: z.boolean().optional(),
  created_at: z.iso.datetime({ offset: true }),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  post_tags: z.array(z.object({ tag: z.object({ name: z.string().min(1), slug }) })),
})

const translation = z.object({
  locale: z.enum(['en', 'ja']),
  source_revision: z.int().positive(),
  is_machine: z.boolean(),
  title: z.string().min(1),
  excerpt: z.string(),
  content: z.string().min(1),
  updated_at: z.iso.datetime({ offset: true }),
})

export function articleDates(row: Pick<z.infer<typeof publishedRow>, 'published_at' | 'created_at' | 'updated_at'>, copy?: { updated_at: string }) {
  return {
    created_at: row.published_at ?? row.created_at,
    updated_at: copy && Date.parse(copy.updated_at) > Date.parse(row.updated_at) ? copy.updated_at : row.updated_at,
  }
}

export const translatedRow = publishedRow.extend({
  translation_revision: z.int().positive(),
  post_translations: z.array(translation),
})

export const publicCard = translatedRow.omit({ content: true }).extend({
  archived: z.boolean(),
  post_translations: z.array(translation.omit({ content: true })),
})

export const publishedSection = z.object({
  id: z.uuid(), content: sectionSchema, published_at: z.iso.datetime({ offset:true }),
})
