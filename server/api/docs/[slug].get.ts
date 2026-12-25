import type { PublicDoc } from '#shared/types/doc'

export default defineEventHandler(async (event): Promise<PublicDoc | { updatedAt: string }> => {
  const slug = requireSlug(event)
  const doc = await readDoc(event, slug)
  if (!doc) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  setHeader(event, 'cache-control', 'no-cache')
  // `?since=` lets live mode poll cheaply; it only gets the full doc once something changed.
  const since = getQuery(event).since
  if (typeof since === 'string' && since === doc.updatedAt) return { updatedAt: doc.updatedAt }
  const { source: _s, rv: _r, ...pub } = doc
  return pub
})
