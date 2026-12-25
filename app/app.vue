<script setup lang="ts">
import { TooltipProvider } from '@/components/ui/tooltip'
import { prefsBootScript } from '@/composables/useReaderPrefs'

const { host } = useSiteName()

useHead({
  titleTemplate: t => (t ? `${t} · ${host}` : host),
  meta: [{ name: 'theme-color', content: '#fdfcfa' }],
  script: [{ innerHTML: prefsBootScript, tagPosition: 'head' }],
})
</script>

<template>
  <NuxtRouteAnnouncer />
  <TooltipProvider :delay-duration="400">
    <NuxtPage />
  </TooltipProvider>
</template>
