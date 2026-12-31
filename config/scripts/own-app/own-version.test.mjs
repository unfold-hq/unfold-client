import { describe, expect, it } from 'vitest'
import { ownVersion } from './own-version.mjs'

describe('ownVersion', () => {
  it('is the one the release names', () => {
    expect(ownVersion({ UNFOLD_DESKTOP_VERSION: '0.1.0' })).toBe('0.1.0')
  })

  it('is that of the last release behind this checkout, or 0.0.0 before the first', () => {
    expect(ownVersion({})).toMatch(/^\d+\.\d+\.\d+$/)
    expect(ownVersion({ UNFOLD_DESKTOP_VERSION: '' })).toBe(ownVersion({}))
  })

  it.each(['v0.1.0', '0.1', '0.1.0-3', 'latest'])('refuses %s', (version) => {
    expect(() => ownVersion({ UNFOLD_DESKTOP_VERSION: version })).toThrow('named like 0.1.0')
  })
})
