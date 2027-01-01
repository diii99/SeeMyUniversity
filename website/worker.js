import { route } from './routes.js'

// Exact static asset paths bypass this handler, except for index aliases.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const target = route(url.pathname)
    if (url.hostname === 'seemyuniversity.space' && url.protocol === 'http:' || target?.redirect) {
      if (url.hostname === 'seemyuniversity.space') url.protocol = 'https:'
      if (target?.redirect) url.pathname = target.redirect
      return Response.redirect(url, 308)
    }
    if (!target) return new Response('Page not found', { status: 404 })
    url.pathname = target.asset
    return env.ASSETS.fetch(new Request(url, request))
  },
}
