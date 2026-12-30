import { writeConflict } from '@/features/posts/publication'
import { createClient } from '@/lib/supabase/server'
import { NextResponse, type NextRequest } from 'next/server'
import { getPostExcerpt } from '@/lib/markdown'
import { generatePostSlug } from '@/server/slug'
import { AccessError, requireAdmin } from '@/lib/server-auth'
import { getValidationMessage, postPayloadSchema } from '@/lib/validation'
import { invalidatePublishedPosts } from '@/server/cache'
import { schedulePostTranslations } from '@/server/auto-translations'
import { extractManagedImageAssets } from '@/features/posts/image-assets'
import { cleanupUnusedImageAssets } from '@/server/image-storage'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const supabase = await createClient()
  const { slug: currentSlug } = await params

  try {
    await requireAdmin(supabase)
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    }
    throw error
  }

  // RLS and the shared guard both enforce administrator-only editing.
  const { data: existingPost, error: readError } = await supabase
    .from('posts')
    .select('id, title, excerpt, content, cover_image, published, updated_at, category')
    .eq('slug', currentSlug)
    .maybeSingle()

  if (readError) {
    console.error('读取待更新的文章失败', readError.message)
    return NextResponse.json({ error: '文章读取失败，请稍后重试' }, { status: 500 })
  }
  if (!existingPost) {
    return NextResponse.json({ error: '文章不存在' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: '请求体必须是有效的 JSON' }, { status: 400 })
  }

  const parsedBody = postPayloadSchema.safeParse(body)
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: getValidationMessage(parsedBody.error) },
      { status: 400 }
    )
  }

  const { title, slug: requestedSlug, content, excerpt, cover_image, tags, category, published } = parsedBody.data
  const conflict = writeConflict(existingPost, request.headers, published, request.nextUrl.searchParams.get('intent') === 'withdraw')
  if (conflict) return NextResponse.json({ error: conflict.error }, { status: conflict.status })
  const newSlug = generatePostSlug(requestedSlug || title)

  if (!newSlug) {
    return NextResponse.json({ error: '标题无法生成有效链接' }, { status: 400 })
  }

  const tagSlugs = tags.map((tag) => generatePostSlug(tag))
  if (tagSlugs.some((tagSlug) => !tagSlug)) {
    return NextResponse.json({ error: '标签无法生成有效链接' }, { status: 400 })
  }

  // The RPC keeps the post row, tags, and join table atomic.
  const { data: post, error } = await supabase
    .rpc('update_reviewed_post', {
      p_post_id: existingPost.id,
      p_expected_updated_at: existingPost.updated_at,
      p_current_slug: currentSlug,
      p_title: title,
      p_new_slug: newSlug,
      p_content: content,
      p_excerpt: excerpt || getPostExcerpt(content),
      p_cover_image: cover_image,
      p_tag_names: tags,
      p_tag_slugs: tagSlugs,
      p_category: Object.hasOwn(body as object, 'category') ? category : existingPost.category,
      p_published: published,
    })
    .single()

  if (error) {
    if (error.code === 'PT409') {
      return NextResponse.json({ error: '文章已在其他页面更新，请重新对照最新版本。' }, { status: 409 })
    }
    if (error.code === '23505') {
      return NextResponse.json({ error: '标题已存在' }, { status: 409 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (post.published && (!existingPost.published || existingPost.title !== post.title ||
      existingPost.excerpt !== post.excerpt || existingPost.content !== post.content)) {
    schedulePostTranslations(supabase, post.id)
  }
  const [readerBuild, imageCleanup] = await Promise.all([
    invalidatePublishedPosts(existingPost.published || post.published),
    cleanupUnusedImageAssets(
      supabase,
      extractManagedImageAssets(existingPost.content, existingPost.cover_image)
    ),
  ])
  return NextResponse.json({ post, imageCleanup, readerBuild })
}
