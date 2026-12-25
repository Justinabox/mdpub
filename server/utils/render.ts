/// <reference path="../markdown-it-plugins.d.ts" />
import createMarkdownIt, { type MarkdownIt, type Token } from 'markdown-it'
import anchor from 'markdown-it-anchor'
import footnote from 'markdown-it-footnote'
import taskLists from 'markdown-it-task-lists'
import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { parse as parseYaml } from 'yaml'
import type { DocMeta, TocItem } from '#shared/types/doc'

// Bump when rendering output changes; stored docs re-render lazily on next read.
export const RENDER_VERSION = 3

export interface Rendered {
  meta: DocMeta
  html: string
  toc: TocItem[]
  minutes: number
  words: number
}

const LANGS = {
  ts: () => import('@shikijs/langs/typescript'),
  tsx: () => import('@shikijs/langs/tsx'),
  js: () => import('@shikijs/langs/javascript'),
  jsx: () => import('@shikijs/langs/jsx'),
  json: () => import('@shikijs/langs/json'),
  jsonc: () => import('@shikijs/langs/jsonc'),
  sh: () => import('@shikijs/langs/shellscript'),
  console: () => import('@shikijs/langs/shellsession'),
  py: () => import('@shikijs/langs/python'),
  go: () => import('@shikijs/langs/go'),
  rust: () => import('@shikijs/langs/rust'),
  swift: () => import('@shikijs/langs/swift'),
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  java: () => import('@shikijs/langs/java'),
  kotlin: () => import('@shikijs/langs/kotlin'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
  vue: () => import('@shikijs/langs/vue'),
  yaml: () => import('@shikijs/langs/yaml'),
  toml: () => import('@shikijs/langs/toml'),
  ini: () => import('@shikijs/langs/ini'),
  sql: () => import('@shikijs/langs/sql'),
  diff: () => import('@shikijs/langs/diff'),
  md: () => import('@shikijs/langs/markdown'),
  docker: () => import('@shikijs/langs/docker'),
  nix: () => import('@shikijs/langs/nix'),
  lua: () => import('@shikijs/langs/lua'),
  ruby: () => import('@shikijs/langs/ruby'),
  php: () => import('@shikijs/langs/php'),
  xml: () => import('@shikijs/langs/xml'),
  graphql: () => import('@shikijs/langs/graphql'),
  ps: () => import('@shikijs/langs/powershell'),
  asm: () => import('@shikijs/langs/asm'),
} as const

const ALIASES: Record<string, keyof typeof LANGS> = {
  typescript: 'ts', mts: 'ts', cts: 'ts', javascript: 'js', mjs: 'js', cjs: 'js',
  bash: 'sh', shell: 'sh', zsh: 'sh', shellscript: 'sh', fish: 'sh', 'shell-session': 'console',
  python: 'py', golang: 'go', rs: 'rust', 'c++': 'cpp', kt: 'kotlin', htm: 'html',
  yml: 'yaml', markdown: 'md', dockerfile: 'docker', rb: 'ruby', powershell: 'ps', svg: 'xml',
  gql: 'graphql', conf: 'ini', env: 'ini', patch: 'diff', h: 'c', hpp: 'cpp', nasm: 'asm',
}

let highlighter: Promise<HighlighterCore> | undefined
const loaded = new Set<string>()

async function getHighlighter() {
  highlighter ??= createHighlighterCore({
    themes: [import('@shikijs/themes/github-light'), import('@shikijs/themes/github-dark')],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  })
  return highlighter
}

/** Resolve a fence language to a loaded shiki grammar name, or undefined for plain text. */
async function ensureLang(hl: HighlighterCore, raw: string): Promise<string | undefined> {
  const key = (ALIASES[raw] ?? raw) as keyof typeof LANGS
  const load = LANGS[key]
  if (!load) return
  if (!loaded.has(key)) {
    await hl.loadLanguage((await load()).default)
    loaded.add(key)
  }
  return (await load()).default.at(-1)!.name
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FRONTMATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

function splitFrontmatter(src: string): [Record<string, unknown>, string] {
  const m = FRONTMATTER.exec(src)
  if (!m) return [{}, src]
  try {
    const data = parseYaml(m[1]!)
    return [data && typeof data === 'object' ? data as Record<string, unknown> : {}, src.slice(m[0].length)]
  }
  catch {
    return [{}, src]
  }
}

const CALLOUTS: Record<string, string> = {
  note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution',
}

/** GitHub-style `> [!NOTE]` alerts. Runs before inline parsing so the marker never renders. */
function callouts(md: MarkdownIt) {
  md.core.ruler.after('block', 'callouts', (state) => {
    const t = state.tokens
    for (let i = 0; i < t.length - 2; i++) {
      if (t[i]!.type !== 'blockquote_open' || t[i + 1]!.type !== 'paragraph_open') continue
      const inline = t[i + 2]!
      const m = /^\[!(\w+)\][ \t]*(.*?)(?:\n|$)/.exec(inline.content)
      const kind = m?.[1]!.toLowerCase()
      if (!m || !kind || !CALLOUTS[kind]) continue
      t[i]!.attrJoin('class', `callout callout-${kind}`)
      inline.content = inline.content.slice(m[0].length)
      const title = new state.Token('html_block', '', 0)
      title.content = `<p class="callout-title">${escapeHtml(m[2] || CALLOUTS[kind]!)}</p>\n`
      t.splice(i + 1, 0, title)
      // A marker alone on its line leaves an empty paragraph behind.
      if (!inline.content.trim()) t.splice(i + 2, 3)
    }
  })
}

function inlineText(tok: Token | undefined): string {
  if (!tok?.children) return tok?.content ?? ''
  return tok.children.filter(c => c.type === 'text' || c.type === 'code_inline').map(c => c.content).join('')
}

function createMd() {
  const md = createMarkdownIt({ html: true, linkify: true, typographer: true, breaks: true })
  md.use(footnote).use(taskLists, { label: true }).use(callouts).use(anchor, {
    level: [2, 3, 4],
    permalink: anchor.permalink.linkInsideHeader({ symbol: '#', placement: 'before', class: 'heading-anchor', ariaHidden: true }),
  })

  md.renderer.rules.table_open = () => '<div class="table-wrap"><table>\n'
  md.renderer.rules.table_close = () => '</table></div>\n'

  const defaultLink = md.renderer.rules.link_open ?? ((t, i, o, _e, s) => s.renderToken(t, i, o))
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const href = String(tokens[idx]!.attrGet('href') ?? '')
    if (/^https?:\/\//.test(href)) {
      tokens[idx]!.attrSet('target', '_blank')
      tokens[idx]!.attrSet('rel', 'noopener noreferrer')
    }
    return defaultLink(tokens, idx, opts, env, self)
  }

  md.renderer.rules.image = (tokens, idx) => {
    const t = tokens[idx]!
    const src = escapeHtml(String(t.attrGet('src') ?? ''))
    const alt = escapeHtml(inlineText(t) || t.content)
    const title = t.attrGet('title')
    const img = `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`
    return title ? `<figure>${img}<figcaption>${escapeHtml(String(title))}</figcaption></figure>` : img
  }

  // Unwrap paragraphs that hold nothing but a single image so they can break out of the text column.
  md.core.ruler.push('figure_images', (state) => {
    const t = state.tokens
    for (let i = 1; i < t.length - 1; i++) {
      const kids = t[i]!.children
      if (t[i]!.type !== 'inline' || t[i - 1]!.type !== 'paragraph_open' || !kids) continue
      const real = kids.filter(c => !(c.type === 'text' && !c.content.trim()) && c.type !== 'softbreak')
      if (real.length && real.every(c => c.type === 'image')) {
        t[i - 1]!.tag = 'div'
        t[i - 1]!.attrJoin('class', real.length > 1 ? 'figure figure-row' : 'figure')
        t[i + 1]!.tag = 'div'
        t[i]!.children = real // newlines between images would otherwise render as <br>
      }
    }
  })
  return md
}

const md = createMd()

function parseFenceInfo(info: string) {
  const lang = (info.trim().split(/\s+/)[0] ?? '').toLowerCase()
  const title = /(?:title|file(?:name)?)=(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(info)
  return { lang, title: title?.[1] ?? title?.[2] ?? title?.[3] }
}

export async function renderMarkdown(source: string, fallbackTitle = 'Untitled'): Promise<Rendered> {
  const [fm, body] = splitFrontmatter(source)
  const env: Record<string, unknown> = {}
  const tokens = md.parse(body, env)

  // A leading H1 becomes the page title (unless frontmatter overrides it with something else).
  let title = typeof fm.title === 'string' ? fm.title : undefined
  if (tokens[0]?.type === 'heading_open' && tokens[0].tag === 'h1') {
    const h1 = inlineText(tokens[1])
    if (!title || title === h1) {
      title = h1
      tokens.splice(0, 3)
    }
  }

  // Highlight fences up front (shiki is async; markdown-it's renderer is not).
  const hl = await getHighlighter()
  for (const tok of tokens) {
    if (tok.type !== 'fence') continue
    const { lang, title: file } = parseFenceInfo(tok.info)
    const code = tok.content.replace(/\n$/, '')
    let inner: string
    if (lang === 'mermaid') {
      inner = `<pre class="mermaid">${escapeHtml(code)}</pre>`
      tok.type = 'html_block'
      tok.content = `<div class="mermaid-wrap">${inner}</div>\n`
      continue
    }
    const grammar = lang ? await ensureLang(hl, lang) : undefined
    inner = grammar
      ? hl.codeToHtml(code, { lang: grammar, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false })
      : `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`
    const label = file ?? (lang && lang !== 'text' && lang !== 'txt' && lang !== 'plain' ? lang : '')
    tok.type = 'html_block'
    tok.content = `<figure class="code-block"${lang ? ` data-lang="${escapeHtml(lang)}"` : ''}>`
      + `<div class="code-head${label ? '' : ' is-bare'}"><span class="code-label${file ? ' is-file' : ''}">${escapeHtml(label)}</span>`
      + `<button type="button" class="code-copy" aria-label="Copy code">Copy</button></div>`
      + `${inner}</figure>\n`
  }

  const toc: TocItem[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    if (t.type === 'heading_open' && (t.tag === 'h2' || t.tag === 'h3')) {
      const id = t.attrGet('id')
      if (id) toc.push({ id: String(id), level: Number(t.tag[1]), text: inlineText(tokens[i + 1]) })
    }
  }

  // Single newlines are line breaks; `breaks: false` opts out for hard-wrapped sources.
  const html = md.renderer.render(tokens, { ...md.options, breaks: fm.breaks !== false }, env)

  const plain = html
    .replace(/<figure class="code-block"[\s\S]*?<\/figure>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
  const cjk = plain.match(/[぀-ヿ㐀-鿿가-힯]/g)?.length ?? 0
  const latin = plain.replace(/[぀-ヿ㐀-鿿가-힯]/g, ' ').split(/\s+/).filter(w => /\w/.test(w)).length
  const minutes = Math.max(1, Math.round(latin / 230 + cjk / 450))

  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const subtitle = str(fm.subtitle) ?? str(fm.description)
  const date = fm.date instanceof Date ? fm.date.toISOString() : str(fm.date)
  const excerpt = plain.replace(/\s+/g, ' ').trim()
  return {
    meta: {
      title: title || fallbackTitle,
      subtitle,
      description: subtitle ?? (excerpt.length > 180 ? `${excerpt.slice(0, 177).trimEnd()}…` : excerpt),
      author: str(fm.author),
      date,
      cover: str(fm.cover) ?? str(fm.image),
      lang: str(fm.lang),
      index: fm.index === true,
    },
    html,
    toc,
    minutes,
    words: latin + cjk,
  }
}
