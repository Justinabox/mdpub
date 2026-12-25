import type { Ref } from 'vue'

const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs'

/** Copy buttons, click-to-zoom images and mermaid diagrams for server-rendered article HTML. */
export function useArticleEnhancements(root: Ref<HTMLElement | null>, isDark: Ref<boolean>) {
  let closeZoom: (() => void) | undefined

  function onClick(e: MouseEvent) {
    const target = e.target as HTMLElement
    const copy = target.closest<HTMLButtonElement>('.code-copy')
    if (copy) {
      const code = copy.closest('.code-block')?.querySelector('pre')?.textContent ?? ''
      navigator.clipboard.writeText(code).then(() => {
        copy.textContent = 'Copied'
        copy.classList.add('copied')
        setTimeout(() => {
          copy.textContent = 'Copy'
          copy.classList.remove('copied')
        }, 1600)
      })
      return
    }
    if (target instanceof HTMLImageElement && target.dataset.zoomable !== undefined && !target.closest('a')) zoom(target)
  }

  function zoom(img: HTMLImageElement) {
    closeZoom?.()
    const rect = img.getBoundingClientRect()
    const overlay = document.createElement('div')
    overlay.className = 'zoom-overlay'
    const clone = img.cloneNode() as HTMLImageElement
    clone.removeAttribute('loading')
    clone.className = 'zoom-img'
    Object.assign(clone.style, { top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` })
    img.style.visibility = 'hidden'
    document.body.append(overlay, clone)

    const margin = innerWidth < 640 ? 12 : 48
    const maxW = Math.min(innerWidth - margin * 2, img.naturalWidth || Infinity)
    const maxH = Math.min(innerHeight - margin * 2, img.naturalHeight || Infinity)
    const scale = Math.min(maxW / rect.width, maxH / rect.height)
    const dx = (innerWidth - rect.width * scale) / 2 - rect.left
    const dy = (innerHeight - rect.height * scale) / 2 - rect.top
    requestAnimationFrame(() => {
      overlay.classList.add('open')
      clone.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`
    })

    const startY = scrollY
    const close = () => {
      closeZoom = undefined
      removeEventListener('scroll', onScroll)
      removeEventListener('keydown', onKey)
      overlay.classList.remove('open')
      clone.style.transform = `translate(0, ${startY - scrollY}px)`
      clone.addEventListener('transitionend', () => {
        img.style.visibility = ''
        overlay.remove()
        clone.remove()
      }, { once: true })
    }
    const onScroll = () => Math.abs(scrollY - startY) > 40 && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    overlay.addEventListener('click', close)
    clone.addEventListener('click', close)
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('keydown', onKey)
    closeZoom = close
  }

  async function renderMermaid() {
    const blocks = root.value?.querySelectorAll<HTMLElement>('pre.mermaid')
    if (!blocks?.length) return
    for (const el of blocks) {
      el.dataset.src ??= el.textContent ?? ''
      el.removeAttribute('data-processed')
      el.textContent = el.dataset.src
    }
    const { default: mermaid } = await import(/* @vite-ignore */ MERMAID_URL)
    mermaid.initialize({ startOnLoad: false, theme: isDark.value ? 'dark' : 'neutral', fontFamily: 'Inter, sans-serif' })
    await mermaid.run({ nodes: [...blocks] })
  }

  function enhance() {
    root.value?.querySelectorAll('img').forEach((img) => {
      if (!img.closest('a')) img.dataset.zoomable = ''
    })
    renderMermaid()
  }

  onMounted(() => {
    root.value?.addEventListener('click', onClick)
    enhance()
  })
  onBeforeUnmount(() => {
    closeZoom?.()
    root.value?.removeEventListener('click', onClick)
  })
  watch(isDark, renderMermaid)

  return { enhance }
}
