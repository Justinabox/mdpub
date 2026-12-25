<script setup lang="ts">
import type { TocItem } from '#shared/types/doc'
import { cn } from '@/lib/utils'

defineProps<{ items: TocItem[], activeId?: string }>()
const emit = defineEmits<{ navigate: [] }>()
</script>

<template>
  <nav aria-label="Table of contents" class="font-sans">
    <p class="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      On this page
    </p>
    <ul class="space-y-0.5 border-l">
      <li v-for="item in items" :key="item.id">
        <a
          :href="`#${item.id}`"
          :class="cn(
            '-ml-px block border-l py-1 pr-2 text-[13px] leading-snug transition-colors',
            item.level === 3 ? 'pl-6' : 'pl-3',
            item.id === activeId
              ? 'border-foreground font-medium text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )"
          @click="emit('navigate')"
        >{{ item.text }}</a>
      </li>
    </ul>
  </nav>
</template>
