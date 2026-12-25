export default defineEventHandler(async (event) => {
  const slug = requireSlug(event)
  const obj = await env(event).BUCKET.get(`docs/${slug}.json`)
  if (!obj) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const doc = await obj.json<{ source: string, filename?: string }>()
  setHeader(event, 'content-type', 'text/markdown; charset=utf-8')
  setHeader(event, 'cache-control', 'no-cache')
  if (getQuery(event).download !== undefined)
    setHeader(event, 'content-disposition', `attachment; filename="${encodeURIComponent(doc.filename || `${slug}.md`)}"`)
  return doc.source
})
