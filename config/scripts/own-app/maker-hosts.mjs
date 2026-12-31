const UNREACHABLE_BY_MAKER_HOST = { orca: 'off', stably: 'none' }
const TOP_LEVEL = { orca: 'dev', stably: 'ai' }

const makerHostPattern = () =>
  new RegExp(
    Object.entries(TOP_LEVEL)
      .map(([name, top]) => `(?<!stablyai\\.)(?<${name}>${name})(\\\\*\\.)${top}(?![\\w-])`)
      .join('|'),
    'g'
  )

export function replaceMakerHosts(text) {
  return text.replace(makerHostPattern(), (...match) => {
    const groups = match.at(-1)
    const [name] = Object.entries(groups).find(([, value]) => value !== undefined)
    const dot = match[0].slice(name.length, -TOP_LEVEL[name].length)
    return `${UNREACHABLE_BY_MAKER_HOST[name]}${dot}test`
  })
}

export function findMakerHosts(text) {
  return [...text.matchAll(makerHostPattern())].map(({ index }) =>
    text.slice(Math.max(0, index - 40), index + 40).replaceAll(/[^\x20-\x7e]/g, '.')
  )
}

const ANALYTICS_INGEST = /[\w.-]*\.i\.posthog\.com|ingest(?:\.\w+)?\.sentry\.io/g

export function findAnalyticsHosts(text) {
  return [...text.matchAll(ANALYTICS_INGEST)].map(([host]) => host)
}
