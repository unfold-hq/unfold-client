const DOT = '.'

const MAKER_DOMAINS = [
  ['orca', 'dev'],
  ['onorca', 'dev'],
  ['stably', 'ai']
].map((labels) => labels.join(DOT))

export const MAKER_HOST_RESOLVER_RULES = MAKER_DOMAINS.flatMap((domain) => [
  `MAP ${domain} ~NOTFOUND`,
  `MAP *.${domain} ~NOTFOUND`
]).join(', ')
