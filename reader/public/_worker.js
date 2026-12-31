// Only studio routes forward credentials. Public HTML is cached separately from code.
const origins = /* BUILD_ORIGINS */ {}
const studio = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const site = env.READER_SITE_ORIGIN || origins.site
    if (!site || url.origin !== new URL(site).origin) {
      return env.ASSETS.fetch(request)
    }
    const upstream = new URL(env.READER_CLASSIC_ORIGIN || origins.classic)
    if (upstream.origin === url.origin) return new Response('Invalid studio origin', { status: 503 })
    if (!isStudio(url.pathname)) return read(request, env, ctx, url, upstream)
    upstream.pathname = url.pathname
    upstream.search = url.search

    const asset = /^\/(?:_next\/|fonts\/|icon\.svg$|apple-icon\.png$)/.test(url.pathname)
    const origin = request.headers.get('origin')
    if (request.method !== 'GET' && request.method !== 'HEAD' && origin !== url.origin) {
      return new Response('Forbidden', { status: 403 })
    }

    const outgoing = new Request(upstream, request)
    outgoing.headers.delete('host')
    outgoing.headers.delete('x-forwarded-host')
    outgoing.headers.set('x-suzijay-studio', '1')
    if (asset) {
      outgoing.headers.delete('cookie')
      outgoing.headers.delete('authorization')
    }

    // Never follow an OAuth redirect with the incoming request's credentials.
    const result = await fetch(outgoing, { redirect: 'manual' })
    const response = new Response(result.body, result)
    const location = response.headers.get('location')
    if (location) {
      const target = new URL(location, upstream)
      if (target.origin === upstream.origin) {
        target.protocol = url.protocol
        target.host = url.host
        response.headers.set('location', target.href)
      }
    }
    if (!asset) {
      response.headers.set('cache-control', 'private, no-store')
      response.headers.set('x-robots-tag', 'noindex')
    }
    return response
  },
}

function isStudio(path) {
  return /^\/(?:dashboard|admin|api\/posts)(?:\/|$)/.test(path)
    || /^\/auth\/(?:login|callback|success|reset-password)\/?$/.test(path)
    || /^\/(?:api\/upload-image|api\/admin\/analytics|_next\/image|icon\.svg|apple-icon\.png|fonts\/studio-(?:latin|wenkai)\.woff2)$/.test(path)
    || path.startsWith('/api/admin/comments/') || path.startsWith('/_next/static/')
}

async function read(request, env, ctx, url, upstream) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
  }
  if (url.pathname.startsWith('/_astro/')) {
    // Pages and Vercel release independently. The origin also has the matching
    // hashed assets if a reader arrives in the interval between deployments.
    const asset = await env.ASSETS.fetch(request)
    if (asset.ok && !asset.headers.get('content-type')?.includes('text/html')) return asset
    if (!/^\/_astro\/[\w.-]+\.(?:js|css)$/.test(url.pathname)) return new Response(null, { status: 404 })
    upstream.pathname = url.pathname
    return fetch(upstream, { method: request.method, redirect: 'manual' })
  }
  // No query, cookies, authorization, locale headers or admin state in this
  // request. Search filters belong to the browser, language is in the path.
  const path = url.pathname
  const image = path.startsWith('/_media/')
  const cache = globalThis.caches?.default
  const key = new Request(url.origin + path)
  let result = await cache?.match(key)
  if (!result) {
    upstream.pathname = '/api/reader/public'
    upstream.searchParams.set('path', path)
    result = await fetch(upstream, { redirect: 'manual' })
    if (result.headers.has('set-cookie')) return new Response(null, { status: 502 })
    if (result.status === 302) {
      const target = new URL(result.headers.get('location'), upstream)
      if (target.origin !== upstream.origin || !/^\/(?:(?:en|ja)\/)?post\/\d+$/.test(target.pathname)) {
        return new Response(null, { status: 502 })
      }
      return Response.redirect(url.origin + target.pathname + url.search, 302)
    }
    if (result.status >= 300 && result.status < 400) return new Response(null, { status: 502 })
    if (result.status === 200 && cache) {
      const copy = new Response(result.clone().body, result)
      copy.headers.delete('vary')
      copy.headers.set('cache-control', image ? 'public, max-age=86400' : 'public, max-age=22')
      ctx.waitUntil(cache.put(key, copy))
    }
  }
  const response = new Response(request.method === 'HEAD' ? null : result.body, result)
  response.headers.set('cache-control', image && result.ok ? 'public, max-age=86400' : 'no-store')
  return response
}

export default studio
