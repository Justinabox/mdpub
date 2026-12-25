// Static HTML pages are served verbatim at /<slug>, ahead of the Nuxt reader.
export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const slug = /^\/([a-z0-9-]+)\/?$/.exec(event.path.split('?')[0]!)?.[1]
  if (!slug || !SLUG_RE.test(slug)) return
  const obj = await env(event).BUCKET.get(pageKey(slug))
  if (!obj) return
  const headers = objectHeaders(obj, { 'cache-control': 'no-cache', 'x-robots-tag': 'noindex' })
  return new Response(event.method === 'HEAD' ? null : obj.body as unknown as BodyInit, { headers })
})
