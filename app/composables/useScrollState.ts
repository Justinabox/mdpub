import type { Ref } from 'vue'
import type { TocItem } from '#shared/types/doc'

/** Reading progress, Medium-style auto-hiding header, and the heading currently in view. */
export function useScrollState(toc: Ref<TocItem[]>, titleEl: Ref<HTMLElement | null>) {
  const progress = ref(0)
  const headerHidden = ref(false)
  const pastTitle = ref(false)
  const activeId = ref<string>()

  let lastY = 0
  let frame = 0
  function update() {
    frame = 0
    const y = scrollY
    const max = document.documentElement.scrollHeight - innerHeight
    progress.value = max > 0 ? Math.min(1, y / max) : 0
    headerHidden.value = y > 240 && y > lastY + 2 ? true : y < lastY - 2 ? false : headerHidden.value
    lastY = y
    pastTitle.value = !!titleEl.value && titleEl.value.getBoundingClientRect().bottom < 56

    let current: string | undefined
    for (const item of toc.value) {
      const el = document.getElementById(item.id)
      if (!el) continue
      if (el.getBoundingClientRect().top < innerHeight * 0.3) current = item.id
      else break
    }
    activeId.value = current
  }
  const onScroll = () => { frame ||= requestAnimationFrame(update) }

  onMounted(() => {
    update()
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    removeEventListener('scroll', onScroll)
    removeEventListener('resize', onScroll)
    cancelAnimationFrame(frame)
  })
  return { progress, headerHidden, pastTitle, activeId }
}
