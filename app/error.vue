<script setup lang="ts">
import type { NuxtError } from '#app'
import { Button } from '@/components/ui/button'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)
useHead({ title: notFound.value ? 'Not found' : 'Error' })
useSeoMeta({ robots: 'noindex' })
useReaderPrefs()
</script>

<template>
  <main class="grid min-h-dvh place-items-center px-6">
    <div class="max-w-md text-center">
      <p class="font-sans text-sm font-medium text-muted-foreground">{{ error.statusCode }}</p>
      <h1 class="mt-3 font-sans text-3xl font-bold tracking-tight">
        {{ notFound ? 'This document isn’t here' : 'Something went wrong' }}
      </h1>
      <p class="mt-4 font-serif text-lg leading-relaxed text-ink-soft">
        {{ notFound ? 'It may have been unpublished, or the link is mistyped.' : error.statusMessage }}
      </p>
      <Button variant="outline" class="mt-8" @click="clearError({ redirect: '/' })">
        Go home
      </Button>
    </div>
  </main>
</template>
