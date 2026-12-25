export default defineEventHandler(async (event) => {
  requireAuth(event)
  const slug = requireSlug(event)
  await deleteDoc(event, slug)
  return { ok: true }
})
