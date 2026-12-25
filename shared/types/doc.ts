export interface TocItem { id: string, text: string, level: number }

export interface DocMeta {
  title: string
  subtitle?: string
  description: string
  author?: string
  date?: string
  cover?: string
  lang?: string
  index: boolean
}

export interface PublicDoc {
  slug: string
  filename?: string
  meta: DocMeta
  html: string
  toc: TocItem[]
  minutes: number
  words: number
  createdAt: string
  updatedAt: string
}
