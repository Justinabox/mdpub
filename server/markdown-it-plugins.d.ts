// These plugins ship without types.
declare module 'markdown-it-footnote' {
  const plugin: (md: import('markdown-it').MarkdownIt) => void
  export default plugin
}

declare module 'markdown-it-task-lists' {
  const plugin: (md: import('markdown-it').MarkdownIt, options?: { enabled?: boolean, label?: boolean, labelAfter?: boolean }) => void
  export default plugin
}
