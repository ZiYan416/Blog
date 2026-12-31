// Pages invokes this Worker only for the studio paths in _routes.json.
// Public reading, search and article assets stay on the static delivery path.
const origins = /* BUILD_ORIGINS */ {}
const studio = {
  async fetch(request, env) {
    const url = new URL(request.url)
    const site = env.READER_SITE_ORIGIN || origins.site
    if (!site || url.origin !== new URL(site).origin) {
      return env.ASSETS.fetch(request)
    }
    const upstream = new URL(env.READER_CLASSIC_ORIGIN || origins.classic)
    if (upstream.origin === url.origin) return new Response('Invalid studio origin', { status: 503 })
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

export default studio
