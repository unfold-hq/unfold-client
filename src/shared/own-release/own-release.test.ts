import { describe, expect, it } from 'vitest'
import { isNewerThanThisApp, readOwnRelease, releaseUrlFor } from './own-release'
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

it('keeps the legacy stable feed and cross-channel offers out of alpha installs', () => {
  const installed = '0.1.0-alpha.9'
  expect(releaseUrlFor(installed)).toBe('https://unfoldhq.dev/updates/desktop/alpha.json')
  expect(readOwnRelease({ version: '0.5.0', build: 5000 }, installed)).toBeNull()
  expect(readOwnRelease({ channel: 'alpha', version: '0.1.0-rc.1' }, installed)).toBeNull()
  expect(readOwnRelease({ channel: 'stable', version: '0.1.0-alpha.10' }, installed)).toBeNull()
  expect(readOwnRelease({ channel: 'alpha', version: '0.1.0-alpha.10' }, '0.1.0')).toBeNull()
})

it.each([
  ['0.1.0-alpha.10', true],
  ['0.1.0-alpha.9', false],
  ['0.1.0-alpha.2', false],
  ['0.0.9-alpha.99', false],
  ['0.1.1-alpha.1', true]
])('compares the sequence of %s numerically within its release', (version, newer) => {
  const installed = '0.1.0-alpha.9'
  const release = readOwnRelease({ channel: 'alpha', version }, installed)
  if (!release) {
    throw new Error('Expected an alpha')
  }
  expect(isNewerThanThisApp(release, installed)).toBe(newer)
})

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
