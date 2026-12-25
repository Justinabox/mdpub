export type Theme = 'light' | 'dark' | 'system'
export type TextSize = 's' | 'm' | 'l'

const THEME_KEY = 'mdpub-theme'
const SIZE_KEY = 'mdpub-size'

/** Runs before first paint so the page never flashes the wrong theme. Keep in sync with apply() below. */
export const prefsBootScript = `try{var t=localStorage.getItem('${THEME_KEY}')||'system',s=localStorage.getItem('${SIZE_KEY}')||'m',c=document.documentElement.classList;if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))c.add('dark');if(s!=='m')c.add('size-'+s)}catch(e){}`

export function useReaderPrefs() {
  const theme = useState<Theme>('reader-theme', () => 'system')
  const size = useState<TextSize>('reader-size', () => 'm')
  const isDark = useState('reader-dark', () => false)

  if (import.meta.client) {
    onMounted(() => {
      try {
        theme.value = (localStorage.getItem(THEME_KEY) as Theme) || 'system'
        size.value = (localStorage.getItem(SIZE_KEY) as TextSize) || 'm'
      }
      catch {}
      const mq = matchMedia('(prefers-color-scheme: dark)')
      const apply = () => {
        const root = document.documentElement.classList
        isDark.value = theme.value === 'dark' || (theme.value === 'system' && mq.matches)
        root.toggle('dark', isDark.value)
        root.remove('size-s', 'size-l')
        if (size.value !== 'm') root.add(`size-${size.value}`)
      }
      apply()
      mq.addEventListener('change', apply)
      onScopeDispose(() => mq.removeEventListener('change', apply))
      watch([theme, size], () => {
        try {
          localStorage.setItem(THEME_KEY, theme.value)
          localStorage.setItem(SIZE_KEY, size.value)
        }
        catch {}
        apply()
      })
    })
  }
  return { theme, size, isDark }
}
