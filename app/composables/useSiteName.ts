/** The site is named after whatever host it is served from, so there is nothing to configure. */
export function useSiteName() {
  const { host } = useRequestURL()
  const dot = host.indexOf('.')
  return dot > 0
    ? { host, name: host.slice(0, dot), rest: host.slice(dot) }
    : { host, name: host, rest: '' }
}
