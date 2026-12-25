/// <reference path="../env.d.ts" />
import type { R2Conditional, R2Object } from '@cloudflare/workers-types'
import type { H3Event } from 'h3'
import type { PublicDoc } from '#shared/types/doc'
import { RENDER_VERSION, renderMarkdown } from './render'

export interface StoredDoc extends PublicDoc {
  source: string
  rv: number
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/
export const ASSET_RE = /^[a-z0-9][a-z0-9._-]{0,120}$/i

export function env(event: H3Event): Env {
  const e = event.context.cloudflare?.env as Env | undefined
  if (!e?.BUCKET) throw createError({ statusCode: 500, statusMessage: 'R2 binding missing' })
  return e
}

export function requireAuth(event: H3Event) {
  const token = env(event).PUBLISH_TOKEN
  const given = getHeader(event, 'authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const enc = new TextEncoder()
  const a = enc.encode(given)
  const b = enc.encode(token ?? '')
  // timingSafeEqual is a Workers addition to WebCrypto, so the standard types don't know it.
  const { subtle } = crypto as unknown as { subtle: { timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean } }
  if (!token || a.byteLength !== b.byteLength || !subtle.timingSafeEqual(a, b))
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
}

export function requireSlug(event: H3Event) {
  const slug = getRouterParam(event, 'slug') ?? ''
  if (!SLUG_RE.test(slug)) throw createError({ statusCode: 400, statusMessage: 'Invalid slug' })
  return slug
}

export const docKey = (slug: string) => `docs/${slug}.json`
export const pageKey = (slug: string) => `pages/${slug}.html`

export async function readDoc(event: H3Event, slug: string): Promise<StoredDoc | null> {
  const obj = await env(event).BUCKET.get(docKey(slug))
  if (!obj) return null
  const doc = await obj.json<StoredDoc>()
  if (doc.rv !== RENDER_VERSION) {
    Object.assign(doc, await renderMarkdown(doc.source, doc.meta.title), { rv: RENDER_VERSION })
    // Skip the write if the doc was updated or unpublished in the meantime.
    event.waitUntil(writeDoc(event, doc, { etagMatches: obj.etag }))
  }
  return doc
}

export function writeDoc(event: H3Event, doc: StoredDoc, onlyIf?: R2Conditional) {
  return env(event).BUCKET.put(docKey(doc.slug), JSON.stringify(doc), {
    onlyIf,
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { title: doc.meta.title, updatedAt: doc.updatedAt, filename: doc.filename ?? '' },
  })
}

/** Response headers for a stored object. R2 is typed with Cloudflare's own Headers; at runtime they are the same. */
export function objectHeaders(obj: R2Object, extra: Record<string, string>) {
  const headers = new Headers()
  obj.writeHttpMetadata(headers as unknown as Parameters<R2Object['writeHttpMetadata']>[0])
  headers.set('etag', obj.httpEtag)
  for (const [name, value] of Object.entries(extra)) headers.set(name, value)
  return headers
}

export async function deleteDoc(event: H3Event, slug: string) {
  const bucket = env(event).BUCKET
  let cursor: string | undefined
  do {
    const page = await bucket.list({ prefix: `assets/${slug}/`, cursor })
    if (page.objects.length) await bucket.delete(page.objects.map(o => o.key))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  await bucket.delete([docKey(slug), pageKey(slug)])
}
