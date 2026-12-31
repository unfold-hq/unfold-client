import { describe, expect, it } from 'vitest'
import { readOwnRelease } from '../../../../src/shared/own-release/own-release'
import { homebrewCask, releaseFor, scoopManifest } from './release-files.mjs'

const described = {
  version: '0.2.1',
  date: '2026-12-30',
  files: ['mac', 'windows', 'linux'].map((system) => ({
    system,
    label: system,
    name: `Unfold-Desktop-0.2.1-${system}.bin`,
    bytes: 10,
    sha256: `sum-of-${system}`
  })),
  packages: [
    {
      system: 'linux',
      label: 'Debian, Ubuntu',
      name: 'Unfold-Desktop-0.2.1-linux.deb',
      bytes: 11,
      sha256: 'sum-of-deb'
    }
  ]
}

describe('release.json', () => {
  it('is what the app reads to learn about a new version', () => {
    expect(readOwnRelease(releaseFor(described))).toEqual({ version: '0.2.1', build: 2001 })
  })

  it('names every installer with its address, size and checksum', () => {
    expect(releaseFor(described).files[2]).toEqual({
      system: 'linux',
      url: 'https://unfoldhq.dev/desktop/download/Unfold-Desktop-0.2.1-linux.bin',
      bytes: 10,
      sha256: 'sum-of-linux'
    })
  })
})

it('names every other way to install it, by command or by address', () => {
  const { channels } = releaseFor(described)
  expect(channels.map(({ name, command, url }) => [name, Boolean(command), url])).toEqual([
    ['Homebrew', true, undefined],
    ['Scoop', true, undefined],
    [
      'Debian, Ubuntu',
      false,
      'https://unfoldhq.dev/desktop/download/Unfold-Desktop-0.2.1-linux.deb'
    ]
  ])
})

it('gives Scoop the Windows installer with its checksum', () => {
  const windows = scoopManifest(described).architecture['64bit']
  expect(windows.hash).toBe('sum-of-windows')
  expect(windows.url).toContain('/Unfold-Desktop-0.2.1-windows.bin#/')
})

it('gives Homebrew the Mac installer', () => {
  const cask = homebrewCask(described)
  expect(cask).toContain('version "0.2.1"')
  expect(cask).toContain('sha256 "sum-of-mac"')
  expect(cask).toContain('/Unfold-Desktop-#{version}-mac.bin"')
})
