import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { getAuthAvatarUrl, getAuthDisplayName, getSafeRedirectPath, isStudioPath } from '@/lib/auth'
import { readerOrigin } from '@/lib/reader-url'

async function syncOAuthProfile(supabase: SupabaseClient, user: User) {
  const displayName = getAuthDisplayName(user)
  const avatarUrl = getAuthAvatarUrl(user)
  const lastSignInAt = new Date().toISOString()

  const { data: profile } = await supabase
    .from('profiles')
    .select('email, display_name, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile) {
    await supabase.from('profiles').insert({
      id: user.id,
      email: user.email,
      display_name: displayName,
      avatar_url: avatarUrl,
      card_bg: 'default',
      last_sign_in_at: lastSignInAt,
    })
    return displayName
  }

  const updates: Record<string, string | null> = {
    last_sign_in_at: lastSignInAt,
  }

  if (user.email && profile.email !== user.email) {
    updates.email = user.email
  }

  if (!profile.display_name && displayName) {
    updates.display_name = displayName
  }

  if (!profile.avatar_url && avatarUrl) {
    updates.avatar_url = avatarUrl
  }

  await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)

  return profile.display_name || displayName
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const origin = request.headers.get('x-suzijay-studio') === '1' && process.env.NEXT_PUBLIC_READER_URL
    ? readerOrigin(process.env.NEXT_PUBLIC_READER_URL)
    : request.nextUrl.origin
  const code = searchParams.get('code')
  const next = getSafeRedirectPath(searchParams.get('next'))
  const error = searchParams.get('error')
  const failedLogin = (message: string) => {
    const url = new URL(isStudioPath(next) ? '/auth/login' : '/auth/success', origin)
    if (isStudioPath(next)) url.searchParams.set('next', next)
    url.searchParams.set('error', isStudioPath(next) ? 'signin' : message)
    return NextResponse.redirect(url)
  }

  if (error) return failedLogin(error)

  if (code) {
    const cookieStore = await cookies()

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          },
        },
      }
    )

    const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

    if (exchangeError) return failedLogin(exchangeError.message)

    const displayName = data.user
      ? await syncOAuthProfile(supabase, data.user)
      : '用户'

    if (isStudioPath(next) || next.startsWith('/auth/reset-password')) {
      return NextResponse.redirect(new URL(next, origin))
    }

    // Redirect to the success page with display params
    const successUrl = new URL('/auth/success', origin)
    successUrl.searchParams.set('name', displayName)
    successUrl.searchParams.set('next', next)
    return NextResponse.redirect(successUrl)
  }

  if (isStudioPath(next)) return failedLogin('登录链接已失效')
  return NextResponse.redirect(`${origin}/`)
}
