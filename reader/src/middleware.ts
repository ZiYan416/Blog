import { defineMiddleware } from 'astro:middleware'
import { staticSite } from './lib/static-site'

export const onRequest = defineMiddleware((context, next) => {
  context.locals.site = staticSite()
  return next()
})
