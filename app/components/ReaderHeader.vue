<script setup lang="ts">
import type { TocItem } from '#shared/types/doc'
import { Check, Download, FileText, Link2, ListTree, Monitor, Moon, MoreHorizontal, Sun } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

const props = defineProps<{
  title: string
  slug: string
  toc: TocItem[]
  activeId?: string
  hidden: boolean
  showTitle: boolean
  progress: number
}>()

const site = useSiteName()
const { theme, size } = useReaderPrefs()
const tocOpen = ref(false)
const copied = ref(false)

async function copyLink() {
  const url = new URL(location.href)
  url.search = ''
  url.hash = ''
  await navigator.clipboard.writeText(url.toString())
  copied.value = true
  setTimeout(() => (copied.value = false), 1600)
}
</script>

<template>
  <header
    class="fixed inset-x-0 top-0 z-40 transition-transform duration-300 ease-out"
    :class="props.hidden && !tocOpen ? '-translate-y-full' : 'translate-y-0'"
  >
    <div
      class="border-b bg-background/80 backdrop-blur-xl backdrop-saturate-150 transition-colors"
      :class="props.progress > 0.002 ? 'border-border' : 'border-transparent'"
    >
      <div class="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <NuxtLink to="/" class="shrink-0 text-[15px] font-semibold tracking-tight">
          {{ site.name }}<span class="text-muted-foreground">{{ site.rest }}</span>
        </NuxtLink>

        <div class="min-w-0 flex-1 text-center">
          <Transition
            enter-active-class="transition duration-300" enter-from-class="opacity-0 translate-y-1"
            leave-active-class="transition duration-200" leave-to-class="opacity-0 translate-y-1"
          >
            <p v-if="props.showTitle" class="hidden truncate text-sm font-medium text-muted-foreground md:block">
              {{ props.title }}
            </p>
          </Transition>
        </div>

        <div class="flex shrink-0 items-center gap-0.5">
          <Sheet v-if="props.toc.length" v-model:open="tocOpen">
            <SheetTrigger as-child>
              <Button variant="ghost" size="icon" class="size-9 min-[1360px]:hidden" aria-label="Contents">
                <ListTree class="size-[18px]" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" class="w-80 gap-0 overflow-y-auto">
              <SheetHeader class="sr-only">
                <SheetTitle>Contents</SheetTitle>
                <SheetDescription>Jump to a section</SheetDescription>
              </SheetHeader>
              <div class="p-6 pt-8">
                <ArticleToc :items="props.toc" :active-id="props.activeId" @navigate="tocOpen = false" />
              </div>
            </SheetContent>
          </Sheet>

          <Tooltip>
            <TooltipTrigger as-child>
              <Button variant="ghost" size="icon" class="size-9" aria-label="Copy link" @click="copyLink">
                <Check v-if="copied" class="size-[18px] text-brand" />
                <Link2 v-else class="size-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{{ copied ? 'Copied' : 'Copy link' }}</TooltipContent>
          </Tooltip>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" size="icon" class="size-9" aria-label="Reading options">
                <MoreHorizontal class="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-52">
              <DropdownMenuLabel class="text-xs font-normal text-muted-foreground">Theme</DropdownMenuLabel>
              <DropdownMenuRadioGroup v-model="theme">
                <DropdownMenuRadioItem value="light"><Sun class="size-4" /> Light</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark"><Moon class="size-4" /> Dark</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system"><Monitor class="size-4" /> System</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel class="text-xs font-normal text-muted-foreground">Text size</DropdownMenuLabel>
              <div class="grid grid-cols-3 gap-1 px-1 pb-1">
                <button
                  v-for="s in (['s', 'm', 'l'] as const)" :key="s" type="button"
                  class="rounded-md py-1.5 font-serif transition-colors hover:bg-accent"
                  :class="[size === s ? 'bg-accent text-foreground' : 'text-muted-foreground', { s: 'text-sm', m: 'text-base', l: 'text-lg' }[s]]"
                  :aria-pressed="size === s"
                  @click="size = s"
                >
                  Aa
                </button>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem as-child>
                <a :href="`/raw/${props.slug}`" target="_blank"><FileText class="size-4" /> View markdown</a>
              </DropdownMenuItem>
              <DropdownMenuItem as-child>
                <a :href="`/raw/${props.slug}?download`"><Download class="size-4" /> Download .md</a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  </header>
</template>
