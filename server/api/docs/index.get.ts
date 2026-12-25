export default defineEventHandler(async (event) => {
  requireAuth(event)
  const bucket = env(event).BUCKET
  const docs: { slug: string, kind: 'md' | 'html', title: string, updatedAt: string, filename: string }[] = []
  for (const [prefix, kind, ext] of [['docs/', 'md', '.json'], ['pages/', 'html', '.html']] as const) {
    let cursor: string | undefined
    do {
      const page = await bucket.list({ prefix, cursor, include: ['customMetadata'] })
      for (const o of page.objects) {
        docs.push({
          slug: o.key.slice(prefix.length, -ext.length),
          kind,
          title: o.customMetadata?.title ?? '',
          updatedAt: o.customMetadata?.updatedAt ?? o.uploaded.toISOString(),
          filename: o.customMetadata?.filename ?? '',
        })
      }
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
  }
  return docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})
