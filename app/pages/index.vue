<script setup lang="ts">
useHead({ title: '' })
useSeoMeta({ description: 'Notes and documents, published straight from markdown.', robots: 'noindex' })
useReaderPrefs()
const site = useSiteName()
</script>

<template>
  <main class="grid min-h-dvh place-items-center px-6">
    <div class="max-w-md text-center">
      <p class="text-[15px] font-semibold tracking-tight">
        {{ site.name }}<span class="text-muted-foreground">{{ site.rest }}</span>
      </p>
      <p class="mt-4 font-serif text-xl leading-relaxed text-ink-soft">
        Documents live at their own links. If someone sent you one, open that link.
      </p>
    </div>
  </main>
</template>
