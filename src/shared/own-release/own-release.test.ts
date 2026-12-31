import { describe, expect, it } from 'vitest'
import { isNewerThanThisApp, readOwnRelease } from './own-release'
import { releaseNumber } from './release-number'

describe('readOwnRelease', () => {
  it('takes the version and its number, and nothing else', () => {
    expect(
      readOwnRelease({ version: '0.1.0', build: 1000, files: [{ url: 'https://example.com' }] })
    ).toEqual({ version: '0.1.0', build: 1000 })
  })

  it.each([
    null,
    'text',
    {},
    { version: '0.1.0' },
    { version: '0.1.0', build: '1000' },
    { version: 1, build: 1000 },
    { version: '0.1', build: 1000 },
    { version: 'v0.1.0', build: 1000 },
    { version: 'click here', build: 1000 },
    { version: '0.1.0\nmore', build: 1000 }
  ])('refuses %j', (value) => {
    expect(readOwnRelease(value)).toBeNull()
  })
})

const FIRST_PUBLIC_BUILD = { version: '1.4.327', build: 3 }

it('counts 0.1.0 as newer than the first public builds, which had the version of Orca', () => {
  expect(isNewerThanThisApp(FIRST_PUBLIC_BUILD, '0.1.0')).toBe(false)
  expect(releaseNumber('0.1.0')).toBeGreaterThan(FIRST_PUBLIC_BUILD.build)
})

it.each([
  ['0.1.1', '0.1.0', true],
  ['0.10.0', '0.9.999', true],
  ['1.0.0', '0.999.999', true],
  ['0.1.0', '0.1.0', false],
  ['0.1.0', '0.2.0', false]
])('says whether %s is newer than %s: %s', (version, thisApp, isNewer) => {
  expect(isNewerThanThisApp({ version, build: releaseNumber(version) }, thisApp)).toBe(isNewer)
})
