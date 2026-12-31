import { describe, expect, it } from 'vitest'
import { ownVersion } from './own-version.mjs'

describe('ownVersion', () => {
  it.each(['0.1.0-alpha.1', '0.1.0-rc.1', '0.1.0'])('accepts %s', (version) => {
    expect(ownVersion({ UNFOLD_DESKTOP_VERSION: version })).toBe(version)
  })

  it('is that of the last release behind this checkout, or 0.0.0 before the first', () => {
    expect(ownVersion({})).toMatch(/^\d+\.\d+\.\d+(?:-(?:alpha|rc)\.\d+)?$/)
    expect(ownVersion({ UNFOLD_DESKTOP_VERSION: '' })).toBe(ownVersion({}))
  })

  it.each(['v0.1.0', '0.1', '0.1.0-3', '0.1.0-alpha.0', 'latest'])('refuses %s', (version) => {
    expect(() => ownVersion({ UNFOLD_DESKTOP_VERSION: version })).toThrow('named like 0.1.0')
  })
})
