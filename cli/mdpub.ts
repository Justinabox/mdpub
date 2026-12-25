#!/usr/bin/env -S bun --no-env-file --config=/dev/null
// mdpub — publish a local .md or .html file to your mdpub server and get a shareable link.
// The flags above stop Bun from loading .env or bunfig.toml out of whatever folder this is run in.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, watch, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const CONFIG_DIR = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'mdpub')
const CONFIG_FILE = join(CONFIG_DIR, 'config.json')
const STATE_FILE = join(CONFIG_DIR, 'state.json')

interface Config { endpoint?: string, token?: string }
interface State { files: Record<string, string> } // absolute path → slug

const c = {
  dim: (s: string) => `\x1b[2m${s}\x1b[22m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[22m`,
  green: (s: string) => `\x1b[32m${s}\x1b[39m`,
  red: (s: string) => `\x1b[31m${s}\x1b[39m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[39m`,
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(readFileSync(file, 'utf8')) }
  }
  catch {
    return fallback
  }
}
function writeJson(file: string, data: unknown) {
  mkdirSync(CONFIG_DIR, { recursive: true })
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 })
}

const config = readJson<Config>(CONFIG_FILE, {})
const trimSlash = (url = '') => url.replace(/\/$/, '')
const endpoint = trimSlash(process.env.MDPUB_ENDPOINT ?? config.endpoint)
// The saved token belongs to the saved endpoint; never send it to a different one.
const token = process.env.MDPUB_TOKEN ?? (endpoint === trimSlash(config.endpoint) ? config.token : undefined)
const state = readJson<State>(STATE_FILE, { files: {} })

function die(msg: string): never {
  console.error(c.red(`✗ ${msg}`))
  process.exit(1)
}

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(endpoint + path, {
    ...init,
    headers: { authorization: `Bearer ${token}`, ...init.headers },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    const msg = (() => {
      try {
        return JSON.parse(body).message
      }
      catch {
        return body.slice(0, 200)
      }
    })()
    die(`${init.method ?? 'GET'} ${path} → ${res.status} ${msg || res.statusText}`)
  }
  return res
}

const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')

const randomSuffix = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('')

function resolveFile(arg: string) {
  const p = resolve(arg.replace(/^~(?=$|\/)/, homedir()))
  if (!existsSync(p) || !statSync(p).isFile()) die(`No such file: ${arg}`)
  return realpathSync(p)
}

function kindOf(file: string): 'md' | 'html' {
  const ext = extname(file).toLowerCase()
  if (ext === '.html' || ext === '.htm') return 'html'
  if (['.md', '.markdown', '.mdx', '.txt'].includes(ext)) return 'md'
  die(`Unsupported file type ${ext || '(none)'} — expected .md or .html`)
}

/** Slug for a target given as a slug, a URL, or a previously published file. */
function slugFromTarget(target: string): string {
  const fromUrl = target.startsWith('http') ? new URL(target).pathname.split('/')[1] : undefined
  if (fromUrl) return fromUrl
  const p = resolve(target.replace(/^~(?=$|\/)/, homedir()))
  if (existsSync(p)) {
    const slug = state.files[realpathSync(p)]
    if (!slug) die(`${target} hasn't been published from this machine`)
    return slug
  }
  return target
}

// ───────────────────────── local asset rewriting ─────────────────────────

// Absolute paths count as local: they're kept only if the file exists on this machine.
const isRemote = (u: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u)

interface Asset { path: string, name: string, type: string }

/**
 * A document from someone else could point at private files or unlisted pages, so only follow references
 * it plausibly needs: files next to it, plus images and media from anywhere. Hidden files never count.
 */
function mayFollow(real: string, dir: string) {
  const rel = relative(realpathSync(dir), real)
  const inside = rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
  if ((inside ? rel : real).split(sep).some(part => part.startsWith('.'))) return false
  return inside || /^(?:image|video|audio)\//.test(Bun.file(real).type)
}

/**
 * Rewrites references to local files: images and attachments become uploaded assets,
 * links to other published files become their docs URLs. Code is left untouched.
 */
function rewriteLocalRefs(source: string, file: string, slug: string, kind: 'md' | 'html', allFiles = false) {
  const dir = dirname(file)
  const assets = new Map<string, Asset>()
  const touched = new Set<string>()
  const skipped = new Set<string>()

  const mapRef = (raw: string): string | undefined => {
    const [pathPart, suffix = ''] = raw.split(/(?=[?#])/, 2) as [string, string?]
    if (!pathPart || isRemote(pathPart)) return
    let rel: string
    try {
      rel = decodeURI(pathPart)
    }
    catch {
      rel = pathPart
    }
    const abs = resolve(dir, rel.replace(/^~(?=\/)/, homedir()))
    if (!existsSync(abs) || !statSync(abs).isFile()) return
    const real = realpathSync(abs)
    const linkedSlug = state.files[real]
    const ext = extname(real).toLowerCase()
    if (!linkedSlug && ['.md', '.markdown', '.html', '.htm'].includes(ext)) return // unpublished sibling doc: leave as-is
    if (!allFiles && !mayFollow(real, dir)) {
      skipped.add(real)
      return
    }
    if (linkedSlug) return `/${linkedSlug}${suffix}`
    touched.add(real)
    let asset = assets.get(real)
    if (!asset) {
      const hash = createHash('sha256').update(readFileSync(real)).digest('hex').slice(0, 16)
      asset = { path: real, name: `${hash}${ext.replace(/[^a-z0-9.]/g, '')}`, type: Bun.file(real).type }
      assets.set(real, asset)
    }
    return `/a/${slug}/${asset.name}${suffix}`
  }

  const htmlAttrs = (s: string) =>
    s.replace(/(\s(?:src|href|poster|data)\s*=\s*)(["'])(.*?)\2/gi, (m, pre, q, url) => {
      const next = mapRef(url.trim())
      return next ? `${pre}${q}${next}${q}` : m
    })

  let out: string
  if (kind === 'html') {
    out = htmlAttrs(source).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, q, url) => {
      const next = mapRef(url.trim())
      return next ? `url(${q}${next}${q})` : m
    })
  }
  else {
    // Split out fenced code blocks and inline code spans so they are never rewritten.
    const parts = source.split(/(^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\2[ \t]*$|`+[^`\n]*`+)/m)
    out = ''
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i] ?? ''
      // split() with two capture groups yields [text, block, fence, text, block, fence, ...]
      if (i % 3 === 2) continue
      if (i % 3 === 1) {
        out += part
        continue
      }
      out += htmlAttrs(part)
        .replace(/(!?\[(?:[^\]\\]|\\.)*\]\()\s*(<[^>]+>|[^)\s]+)((?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\))/g, (m, pre, url, post) => {
          const bare = url.startsWith('<') ? url.slice(1, -1) : url
          const next = mapRef(bare)
          return next ? `${pre}${next}${post}` : m
        })
        .replace(/^(\s{0,3}\[[^\]]+\]:\s*)(<[^>]+>|\S+)/gm, (m, pre, url) => {
          const next = mapRef(url.startsWith('<') ? url.slice(1, -1) : url)
          return next ? `${pre}${next}` : m
        })
    }
  }
  return { out, assets: [...assets.values()], touched, skipped }
}

async function uploadAssets(slug: string, assets: Asset[]) {
  const uploaded: string[] = []
  const queue = [...assets]
  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) {
      const head = await fetch(`${endpoint}/a/${slug}/${a.name}`, { method: 'HEAD' })
      if (head.ok) continue
      await api(`/api/assets/${slug}/${a.name}`, {
        method: 'PUT',
        headers: { 'content-type': a.type },
        body: readFileSync(a.path),
      })
      uploaded.push(a.path)
    }
  }))
  return uploaded
}

// ───────────────────────── commands ─────────────────────────

async function publish(file: string, opts: { slug?: string, quiet?: boolean, allFiles?: boolean }) {
  const kind = kindOf(file)
  let slug = opts.slug ?? state.files[file]
  if (slug && !/^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(slug)) die(`Invalid slug "${slug}" — use a-z, 0-9 and dashes`)
  if (!slug) slug = `${slugify(basename(file, extname(file))) || 'doc'}-${randomSuffix()}`

  const source = readFileSync(file, 'utf8')
  const { out, assets, touched, skipped } = rewriteLocalRefs(source, file, slug, kind, opts.allFiles)
  const uploaded = await uploadAssets(slug, assets)
  const res = await api(`/api/docs/${slug}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ [kind === 'html' ? 'html' : 'markdown']: out, filename: basename(file) }),
  })
  const result = { ...await res.json() as { title: string, created: boolean }, url: `${endpoint}/${slug}` }

  if (state.files[file] !== slug) {
    state.files[file] = slug
    writeJson(STATE_FILE, state)
  }
  if (!opts.quiet) {
    const extra = assets.length ? c.dim(` · ${assets.length} asset${assets.length > 1 ? 's' : ''}${uploaded.length ? `, ${uploaded.length} uploaded` : ''}`) : ''
    console.log(`${c.green('✓')} ${result.created ? 'Published' : 'Updated'} ${c.bold(result.title)}${extra}`)
    for (const path of skipped) console.log(`  ${c.red('Skipped')} ${path.replace(homedir(), '~')}`)
    if (skipped.size) console.log(c.dim('  Hidden files, and non-media files outside the document\'s folder, need --all-files.'))
  }
  // Always name what went online, including in watch mode.
  for (const path of uploaded) console.log(c.dim(`  Uploaded ${path.replace(homedir(), '~')}`))
  return { ...result, touched }
}

function copy(text: string) {
  try {
    Bun.spawnSync(['pbcopy'], { stdin: new TextEncoder().encode(text) })
    return true
  }
  catch {
    return false
  }
}

function openUrl(url: string) {
  try {
    Bun.spawn([process.platform === 'darwin' ? 'open' : 'xdg-open', url], { stdout: 'ignore', stderr: 'ignore' })
  }
  catch {} // no browser opener; the link is printed anyway
}

const HELP = `${c.bold('mdpub')} — publish markdown or HTML${endpoint ? ` to ${endpoint}` : ''}

${c.bold('Usage')}
  mdpub <file>                 publish (or update) a .md / .html file, copy the link
  mdpub watch <file>           republish on every save; opens a live-reloading view
  mdpub ls                     list published documents
  mdpub rm <file|slug|url>     unpublish
  mdpub open <file|slug>       open in the browser
  mdpub login [token]          save the publish token (first time: add --endpoint <url>)

${c.bold('Options')}
  -s, --slug <slug>            choose the link: ${endpoint || 'https://docs.example.com'}/<slug>
  -o, --open                   open the page after publishing
      --all-files              also follow links to files that are hidden or outside the document's folder
      --endpoint <url>         with login: the server to publish to
  -h, --help

The link for a file is remembered, so re-running updates the same URL.
Local images and linked files are uploaded automatically.`

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      slug: { type: 'string', short: 's' },
      open: { type: 'boolean', short: 'o' },
      'all-files': { type: 'boolean' },
      endpoint: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const [cmd, ...rest] = positionals
  if (values.help || !cmd) return console.log(HELP)
  if (cmd !== 'login' && (!endpoint || !token))
    die(`Not logged in. Run ${c.bold('mdpub login --endpoint https://docs.example.com')} first.`)

  switch (cmd) {
    case 'login': {
      const t = rest[0] ?? prompt('Publish token:')?.trim()
      if (!t) die('No token given')
      const url = values.endpoint ?? config.endpoint
      if (!url || !URL.canParse(url)) die(`Which server? Add ${c.bold('--endpoint https://docs.example.com')}`)
      writeJson(CONFIG_FILE, { ...config, token: t, endpoint: url })
      return console.log(`${c.green('✓')} Saved to ${c.dim(CONFIG_FILE)}`)
    }

    case 'ls':
    case 'list': {
      const docs = await (await api('/api/docs')).json() as { slug: string, kind: string, title: string, updatedAt: string }[]
      if (!docs.length) return console.log(c.dim('Nothing published yet.'))
      const local = Object.fromEntries(Object.entries(state.files).map(([f, s]) => [s, f]))
      for (const d of docs) {
        const when = new Date(d.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        const file = local[d.slug] ? c.dim(`  ${local[d.slug]!.replace(homedir(), '~')}`) : ''
        console.log(`${c.dim(when.padEnd(20))} ${c.dim(d.kind.padEnd(4))} ${c.bold(d.title || d.slug)}\n${' '.repeat(26)}${c.cyan(`${endpoint}/${d.slug}`)}${file}`)
      }
      return
    }

    case 'rm':
    case 'unpublish': {
      if (!rest[0]) die('Usage: mdpub rm <file|slug|url>')
      const slug = slugFromTarget(rest[0])
      await api(`/api/docs/${slug}`, { method: 'DELETE' })
      for (const [f, s] of Object.entries(state.files)) if (s === slug) delete state.files[f]
      writeJson(STATE_FILE, state)
      return console.log(`${c.green('✓')} Unpublished ${c.dim(`${endpoint}/${slug}`)}`)
    }

    case 'open': {
      if (!rest[0]) die('Usage: mdpub open <file|slug>')
      openUrl(`${endpoint}/${slugFromTarget(rest[0])}`)
      return
    }

    case 'watch': {
      if (!rest[0]) die('Usage: mdpub watch <file>')
      const file = resolveFile(rest[0])
      let touched = new Set<string>()
      let seen = new Map<string, number | undefined>()
      const mtime = (p: string) => statSync(p, { throwIfNoEntry: false })?.mtimeMs
      const note = () => {
        for (const p of [file, ...touched]) if (!seen.has(p)) seen.set(p, mtime(p))
      }
      note()
      const first = await publish(file, { slug: values.slug, allFiles: values['all-files'] })
      const url = first.url
      touched = first.touched
      note()
      console.log(`  ${c.cyan(url)}${copy(url) ? c.dim('  (copied)') : ''}`)
      openUrl(`${url}?live`)
      console.log(c.dim('  Watching for changes — Ctrl-C to stop'))

      let timer: Timer | undefined
      let busy = false
      const dirs = () => new Set([dirname(file), ...[...touched].map(p => dirname(p))])
      const watchers = new Map<string, ReturnType<typeof watch>>()
      const rewatch = () => {
        for (const d of dirs()) {
          if (watchers.has(d)) continue
          // The reported file name is unreliable when several files change at once, so run() checks for itself.
          watchers.set(d, watch(d, () => {
            clearTimeout(timer)
            timer = setTimeout(run, 200)
          }))
        }
      }
      const run = async () => {
        if (busy) return void (timer = setTimeout(run, 200))
        busy = true
        try {
          if (!existsSync(file) || ![file, ...touched].some(p => mtime(p) !== seen.get(p))) return
          const t = Date.now()
          seen = new Map()
          note();
          ({ touched } = await publish(file, { slug: values.slug, quiet: true, allFiles: values['all-files'] }))
          console.log(`${c.dim(new Date().toLocaleTimeString())} ${c.green('↻')} updated ${c.dim(`${Date.now() - t}ms`)}`)
          note()
          rewatch()
        }
        catch (e) {
          console.error(c.red(`✗ ${(e as Error).message}`))
        }
        finally {
          busy = false
        }
      }
      rewatch()
      await new Promise(() => {})
      return
    }

    default: {
      if (rest.length) die(`Unknown command "${cmd}". Run mdpub --help`)
      const file = resolveFile(cmd)
      const { url } = await publish(file, { slug: values.slug, allFiles: values['all-files'] })
      console.log(`  ${c.cyan(url)}${copy(url) ? c.dim('  (copied)') : ''}`)
      if (values.open) openUrl(url)
    }
  }
}

try {
  await main()
}
catch (e) {
  const err = e as Error & { code?: string, path?: string }
  die(err.code === 'ConnectionRefused' || err.code === 'FailedToOpenSocket'
    ? `Can't reach ${endpoint} (${err.code})`
    : err.message)
}
