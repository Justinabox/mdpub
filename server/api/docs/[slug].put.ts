import { RENDER_VERSION, renderMarkdown } from '../../utils/render'

// One endpoint for both kinds: `{ markdown }` renders a reader page, `{ html }` is served verbatim.
export default defineEventHandler(async (event) => {
  requireAuth(event)
  const slug = requireSlug(event)
  const body = await readBody<{ markdown?: string, html?: string, filename?: string }>(event)
  const bucket = env(event).BUCKET
  const url = `${getRequestURL(event).origin}/${slug}`
  const now = new Date().toISOString()

  if (typeof body?.html === 'string') {
    const prev = await bucket.head(pageKey(slug))
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(body.html)?.[1]?.trim() || body.filename || slug
    await bucket.put(pageKey(slug), body.html, {
      httpMetadata: { contentType: 'text/html; charset=utf-8' },
      customMetadata: { title, updatedAt: now, filename: body.filename ?? '' },
    })
    await bucket.delete(docKey(slug))
    return { slug, url, title, kind: 'html', created: !prev }
  }

  if (typeof body?.markdown !== 'string') throw createError({ statusCode: 400, statusMessage: 'markdown or html required' })
  const fallback = body.filename?.replace(/\.(md|markdown|mdx)$/i, '').replace(/[-_]+/g, ' ')
  const rendered = await renderMarkdown(body.markdown, fallback)
  const existing = await readDoc(event, slug)
  await writeDoc(event, {
    slug,
    source: body.markdown,
    filename: body.filename,
    ...rendered,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    rv: RENDER_VERSION,
  })
  await bucket.delete(pageKey(slug))
  return { slug, url, title: rendered.meta.title, kind: 'md', created: !existing }
})
