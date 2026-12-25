export default defineEventHandler(async (event) => {
  requireAuth(event)
  const slug = requireSlug(event)
  const name = getRouterParam(event, 'name') ?? ''
  if (!ASSET_RE.test(name)) throw createError({ statusCode: 400, statusMessage: 'Invalid asset name' })
  const body = await readRawBody(event, false)
  if (!body?.length) throw createError({ statusCode: 400, statusMessage: 'Empty body' })
  await env(event).BUCKET.put(`assets/${slug}/${name}`, body, {
    httpMetadata: { contentType: getHeader(event, 'content-type') ?? 'application/octet-stream' },
  })
  return { url: `/a/${slug}/${name}` }
})
