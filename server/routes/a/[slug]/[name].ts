// Asset names are content hashes (assigned by the CLI), so they can be cached forever.
export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') throw createError({ statusCode: 405 })
  const slug = requireSlug(event)
  const name = getRouterParam(event, 'name') ?? ''
  if (!ASSET_RE.test(name)) throw createError({ statusCode: 404 })
  const bucket = env(event).BUCKET
  const key = `assets/${slug}/${name}`
  const obj = event.method === 'HEAD' ? await bucket.head(key) : await bucket.get(key)
  if (!obj) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const headers = objectHeaders(obj, {
    'content-length': String(obj.size),
    'cache-control': 'public, max-age=31536000, immutable',
  })
  return new Response('body' in obj ? obj.body as BodyInit : null, { headers })
})
