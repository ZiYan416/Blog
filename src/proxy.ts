import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/lib/types'
import { getLoginRedirect } from '@/lib/admin-data'
import { isStudioPath } from '@/lib/auth'

export async function proxy(request: NextRequest) {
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
    '/auth/:path*',
    '/dashboard/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/register/:path*',
  ],
}
