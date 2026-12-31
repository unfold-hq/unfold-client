import { describe, expect, it } from 'vitest'
import { MAKER_HOST_RESOLVER_RULES } from './unreachable-maker-hosts'

describe('MAKER_HOST_RESOLVER_RULES', () => {
  const makerDomains = [
    ['orca', 'dev'],
    ['onorca', 'dev'],
    ['stably', 'ai']
  ].map((labels) => labels.join('.'))

  it.each(makerDomains)(
    'maps %s and every name below it to nothing',
    (domain) => {
      const rules = MAKER_HOST_RESOLVER_RULES.split(', ')
      expect(rules).toContain(`MAP ${domain} ~NOTFOUND`)
      expect(rules).toContain(`MAP *.${domain} ~NOTFOUND`)
    }
  )
})
