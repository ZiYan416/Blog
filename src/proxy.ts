import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/lib/types'
import { getLoginRedirect } from '@/lib/admin-data'
import { getSafeRedirectPath, isStudioPath } from '@/lib/auth'
import { readerOrigin, studioHref } from '@/lib/reader-url'

function classicStudioRedirect(request: NextRequest) {
  // The Pages Worker reaches the same Next.js origin. This marker only prevents
  // a redirect loop. The session and admin checks below still apply.
  if ((request.method !== 'GET' && request.method !== 'HEAD') ||
    request.headers.get('x-suzijay-studio') === '1') return null

  const { pathname, searchParams, search, origin } = request.nextUrl
  const path = pathname === '/' ? getSafeRedirectPath(searchParams.get('next'), '/') : pathname + search
  if (!isStudioPath(path) && pathname !== '/auth/login') return null

  const classic = process.env.READER_CLASSIC_ORIGIN?.trim()
  if (!classic || ![readerOrigin(classic), 'https://www.lunalbl.com', 'https://lunalbl.com'].includes(origin)) return null

  const target = new URL(studioHref(path), origin)
  if (target.origin === origin) return null
  if (target.pathname === '/admin' || target.pathname === '/admin/') target.pathname = '/dashboard'
  target.searchParams.delete('_rsc')
  const response = NextResponse.redirect(target)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function proxy(request: NextRequest) {
  const destination = classicStudioRedirect(request)
  if (destination) return destination

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const isAuth = request.nextUrl.pathname.startsWith('/auth')
  const isStudio = isStudioPath(request.nextUrl.pathname)
  const isProfile = request.nextUrl.pathname.startsWith('/profile')
  const isRegisterPage = request.nextUrl.pathname.startsWith('/register')

  if (isAuth || isStudio || isProfile || isRegisterPage) {
    let user = null
    try {
      const { data } = await supabase.auth.getUser()
      user = data.user
    } catch {
      // 捕获 "Invalid Refresh Token" 等错误，防止中间件崩溃
      // 视为未登录状态，后续逻辑会处理重定向
    }

    if (!user && (isStudio || isProfile)) {
      const next = request.nextUrl.clone()
      next.searchParams.delete('_rsc')
      return NextResponse.redirect(new URL(getLoginRedirect(next.pathname + next.search), request.url))
    }

    // 2. 已登录用户访问注册页 -> 重定向到控制台
    if (user && (isRegisterPage)) {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }
  }

  return response
}

export const config = {
  matcher: [
    { source: '/', has: [{ type: 'query', key: 'next' }] },
    '/auth/:path*',
    '/dashboard/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/register/:path*',
  ],
}
