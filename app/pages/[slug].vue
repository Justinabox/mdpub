<script setup lang="ts">
import type { PublicDoc } from '#shared/types/doc'

const route = useRoute()
const slug = String(route.params.slug)
const { data: doc, error } = await useFetch<PublicDoc>(`/api/docs/${slug}`)
if (error.value || !doc.value)
  throw createError({ statusCode: error.value?.statusCode ?? 404, statusMessage: 'Document not found', fatal: true })

const meta = computed(() => doc.value!.meta)
const toc = computed(() => doc.value!.toc)
const showToc = computed(() => toc.value.length >= 3)

const origin = useRequestURL().origin
const absolute = (u?: string) => (u && u.startsWith('/') ? origin + u : u)
useHead({ title: () => meta.value.title, htmlAttrs: { lang: () => meta.value.lang ?? 'en' } })
useSeoMeta({
  description: () => meta.value.description,
  ogTitle: () => meta.value.title,
  ogDescription: () => meta.value.description,
  ogType: 'article',
  ogUrl: `${origin}/${slug}`,
  ogSiteName: useSiteName().host,
  ogImage: () => absolute(meta.value.cover),
  twitterCard: () => (meta.value.cover ? 'summary_large_image' : 'summary'),
  articlePublishedTime: () => meta.value.date ?? doc.value!.createdAt,
  articleModifiedTime: () => doc.value!.updatedAt,
  articleAuthor: () => (meta.value.author ? [meta.value.author] : undefined),
  robots: () => (meta.value.index ? 'index, follow' : 'noindex, nofollow'),
})

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const published = computed(() => fmt(meta.value.date ?? doc.value!.createdAt))
const updated = computed(() => {
  const u = fmt(doc.value!.updatedAt)
  return u !== published.value ? u : undefined
})

const titleEl = ref<HTMLElement | null>(null)
const bodyEl = ref<HTMLElement | null>(null)
const { isDark } = useReaderPrefs()
const { progress, headerHidden, pastTitle, activeId } = useScrollState(toc, titleEl)
const { enhance } = useArticleEnhancements(bodyEl, isDark)

// `?live` (opened by `mdpub watch`) swaps in new content as the file is saved, keeping scroll position.
if (import.meta.client && route.query.live !== undefined) {
  onMounted(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return
      try {
        const next = await $fetch<PublicDoc | { updatedAt: string }>(`/api/docs/${slug}`, { query: { since: doc.value!.updatedAt } })
        if ('html' in next) {
          doc.value = next
          await nextTick()
          enhance()
        }
      }
      catch {}
    }, 1500)
    onBeforeUnmount(() => clearInterval(timer))
  })
}

const toTop = () => scrollTo({ top: 0 })
</script>

<template>
  <div class="min-h-dvh">
    <div
      class="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-brand will-change-transform"
      :style="{ transform: `scaleX(${progress})` }"
    />
    <ReaderHeader
      :title="meta.title" :slug="slug" :toc="showToc ? toc : []" :active-id="activeId"
      :hidden="headerHidden" :show-title="pastTitle" :progress="progress"
    />

    <aside
      v-if="showToc"
      class="fixed top-32 hidden max-h-[calc(100dvh-10rem)] w-52 overflow-y-auto transition-opacity duration-500 min-[1360px]:block"
      :class="pastTitle ? 'opacity-100' : 'opacity-60 hover:opacity-100'"
      style="left: max(1.5rem, calc(50% - 39.5rem))"
    >
      <ArticleToc :items="toc" :active-id="activeId" />
    </aside>

    <main class="px-5 pb-28 pt-24 sm:px-6 md:pt-32">
      <article class="mx-auto max-w-[42.5rem]">
        <header class="mb-10 md:mb-14">
          <h1
            ref="titleEl"
            class="text-balance font-sans text-[2rem] font-bold leading-[1.13] tracking-[-0.026em] sm:text-[2.6rem] md:text-[2.9rem]"
          >
            {{ meta.title }}
          </h1>
          <p v-if="meta.subtitle" class="mt-4 text-pretty font-sans text-lg leading-snug text-muted-foreground sm:text-[1.35rem]">
            {{ meta.subtitle }}
          </p>
          <div class="mt-7 flex items-center gap-3 font-sans text-sm text-muted-foreground">
            <span
              v-if="meta.author"
              class="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-foreground"
            >{{ meta.author.slice(0, 1).toUpperCase() }}</span>
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span v-if="meta.author" class="font-medium text-foreground">{{ meta.author }}</span>
              <span v-if="meta.author" aria-hidden="true">·</span>
              <span>{{ doc!.minutes }} min read</span>
              <span aria-hidden="true">·</span>
              <time :datetime="meta.date ?? doc!.createdAt">{{ published }}</time>
            </div>
          </div>
          <img
            v-if="meta.cover" :src="meta.cover" alt=""
            class="mt-10 w-full rounded-lg md:-mx-10 md:w-[calc(100%+5rem)] md:max-w-none"
          >
        </header>

        <div ref="bodyEl" class="article" v-html="doc!.html" />

        <footer class="mt-20 flex flex-wrap items-center justify-between gap-4 border-t pt-6 font-sans text-sm text-muted-foreground">
          <p>
            Published {{ published }}<template v-if="updated">
              · Updated {{ updated }}
            </template>
          </p>
          <button type="button" class="transition-colors hover:text-foreground" @click="toTop">
            Back to top ↑
          </button>
        </footer>
      </article>
    </main>
  </div>
</template>
