import { mkdtemp, writeFile, readFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyReleaseProtocol } from './release-protocol'
import { prepareAppImage, isQuiet } from './idle-install'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWN_VERSION } from '#shared/own-release/own-version'
import { releaseNumber } from '#shared/own-release/release-number'
import type { UpdateStatus } from '#shared/updater/update-status-types'

const electron = vi.hoisted(() => ({
  listeners: new Map<string, () => void>(),
  openExternal: vi.fn(async () => {})
}))
const network = vi.hoisted(() => ({ fetch: vi.fn() }))

vi.mock('electron', () => ({
  app: { on: (name: string, run: () => void) => electron.listeners.set(name, run) },
  powerMonitor: { on: (name: string, run: () => void) => electron.listeners.set(name, run) },
  shell: { openExternal: electron.openExternal }
}))
vi.mock('../../network/main-session-fetch', () => ({ mainSessionFetch: network.fetch }))
vi.mock('../../i18n/main-i18n', () => ({ translateMain: (_key: string, text: string) => text }))

const { OwnReleaseCheck } = await import('./own-release-check')

const HOUR_MS = 60 * 60 * 1000
const NEWER_VERSION = '9.0.0'
const answer = (version: string) => ({
  ok: true,
  status: 200,
  json: async () => ({ version, build: releaseNumber(version) })
})

function setUp(options: { isWanted?: boolean } = {}) {
  const sent: UpdateStatus[] = []
  const wanted = { current: options.isWanted ?? true }
  const check = new OwnReleaseCheck({
    isWanted: () => wanted.current,
    currentStatus: () => sent.at(-1) ?? { state: 'idle' },
    sendStatus: (status) => void sent.push(status)
  })
  return { check, sent, wanted }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  network.fetch.mockResolvedValue(answer(OWN_VERSION))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  network.fetch.mockReset()
  electron.openExternal.mockClear()
  electron.listeners.clear()
})

describe('OwnReleaseCheck', () => {
  it('asks only unfoldhq.dev, at the start and once a day', async () => {
    const { check } = setUp()
    check.start()
    await vi.advanceTimersByTimeAsync(23 * HOUR_MS)
    electron.listeners.get('browser-window-focus')?.()
    await vi.advanceTimersByTimeAsync(0)
    expect(network.fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(HOUR_MS)
    expect(network.fetch).toHaveBeenCalledTimes(2)
    const addresses = new Set(network.fetch.mock.calls.map(([address]) => address))
    expect([...addresses]).toEqual(['https://unfoldhq.dev/desktop/download/release.json'])
  })

  it('says nothing when this version is the newest', async () => {
    const { check, sent } = setUp()
    check.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sent).toEqual([])
  })

  it('offers a newer version and opens our own page for it', async () => {
    network.fetch.mockResolvedValue(answer(NEWER_VERSION))
    const { check, sent } = setUp()
    expect(check.openPageForOffer()).toBe(false)
    check.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sent).toEqual([
      {
        state: 'available',
        version: NEWER_VERSION,
        changelog: null,
        releaseUrl: 'https://unfoldhq.dev/desktop',
        opensDownloadPage: true
      }
    ])
    expect(check.openPageForOffer()).toBe(true)
    expect(electron.openExternal).toHaveBeenCalledExactlyOnceWith('https://unfoldhq.dev/desktop')
  })

  it('asks nothing while the setting is off, and at once when it goes on', async () => {
    const { check, wanted } = setUp({ isWanted: false })
    check.start()
    await vi.advanceTimersByTimeAsync(48 * HOUR_MS)
    expect(network.fetch).not.toHaveBeenCalled()
    wanted.current = true
    check.applySetting()
    await vi.advanceTimersByTimeAsync(0)
    expect(network.fetch).toHaveBeenCalledTimes(1)
  })

  it('stops asking when the setting goes off', async () => {
    const { check, wanted } = setUp()
    check.start()
    await vi.advanceTimersByTimeAsync(0)
    wanted.current = false
    check.applySetting()
    await vi.advanceTimersByTimeAsync(72 * HOUR_MS)
    expect(network.fetch).toHaveBeenCalledTimes(1)
  })

  it('answers a person who asks, also with the setting off', async () => {
    const { check, sent } = setUp({ isWanted: false })
    await check.checkForPerson()
    expect(sent).toEqual([
      { state: 'checking', userInitiated: true },
      { state: 'not-available', userInitiated: true }
    ])
    await vi.advanceTimersByTimeAsync(72 * HOUR_MS)
    expect(network.fetch).toHaveBeenCalledTimes(1)
  })

  it('answers a person who asks while a check already runs', async () => {
    let finish = (_response: unknown): void => {}
    network.fetch.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { check, sent } = setUp()
    check.start()
    void check.checkForPerson()
    finish(answer(OWN_VERSION))
    await vi.advanceTimersByTimeAsync(0)
    expect(network.fetch).toHaveBeenCalledTimes(1)
    expect(sent.at(-1)).toEqual({ state: 'not-available', userInitiated: true })
  })

  it.each([
    ['no answer', () => network.fetch.mockRejectedValue(new Error('offline'))],
    ['a page that is missing', () => network.fetch.mockResolvedValue({ ok: false, status: 404 })],
    [
      'something that is no release',
      () => network.fetch.mockResolvedValue({ ok: true, json: async () => ({ version: 'x' }) })
    ]
  ])('tells only a person who asked about %s, and tries again after an hour', async (_, fail) => {
    fail()
    const { check, sent } = setUp()
    check.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sent).toEqual([])
    await vi.advanceTimersByTimeAsync(HOUR_MS)
    expect(network.fetch).toHaveBeenCalledTimes(2)
    await check.checkForPerson()
    expect(sent.at(-1)).toMatchObject({ state: 'error', userInitiated: true })
  })
})

it('keeps auto installs on their own channel and rejects an unverified replacement', async () => {
  const { latestRelease } = await import('./desktop-release')
  const rows = [
    '1.0.0-alpha.9',
    '1.0.0-alpha.10',
    '1.0.0-alpha.11',
    '1.0.0-rc.1',
    '1.0.0',
    '2.0.0-alpha.1'
  ].map((version) => ({
    tag_name: `v${version}`,
    draft: version === '2.0.0-alpha.1',
    assets: [
      {
        name: `Unfold-Desktop-${version}-mac-arm64.zip`,
        state: 'uploaded',
        size: 45,
        digest: version.endsWith('.11') ? '' : `sha256:${'1'.repeat(64)}`
      }
    ]
  }))
  expect(latestRelease(rows, '1.0.0-alpha.8')?.version).toBe('1.0.0-alpha.10')
  expect(latestRelease(rows, '1.0.0-alpha.10')).toBeUndefined()
  expect(latestRelease(rows, '0.9.0')?.version).toBe('1.0.0')
  expect(latestRelease(rows, '0.9.0', 'windows.exe')).toBeUndefined()
  expect(latestRelease(rows, '0.9.0', 'mac-arm64.zip', 3)).toBeUndefined()
})

it('defers a prepared restart when input or local work resumes', () => {
  expect(isQuiet([{ state: 'done' }], 600, false)).toBe(true)
  expect(isQuiet([{ state: 'waiting' }], 600, false)).toBe(false)
  expect(isQuiet([{ state: 'working' }], 600, false)).toBe(false)
  expect(isQuiet([], 1, false)).toBe(false)
  expect(isQuiet([], 600, true)).toBe(false)
})

it.skipIf(process.platform === 'win32')(
  'does not overwrite a newer AppImage installed after staging',
  async () => {
    const folder = await mkdtemp(join(tmpdir(), 'unfold-upgrade-'))
    try {
      const image = join(folder, 'Unfold.AppImage')
      const archive = join(folder, 'download')
      await writeFile(image, 'prior')
      await writeFile(archive, 'release')
      const update = await prepareAppImage(image, archive)
      await update.install()
      expect(await readFile(image, 'utf8')).toBe('release')
      expect(await readFile(`${image}.unfold-previous`, 'utf8')).toBe('prior')
      const stale = await prepareAppImage(image, archive)
      await rename(archive, image)
      await expect(stale.install()).rejects.toThrow('AppImage changed during update')
      expect(await readFile(`${image}.unfold-previous`, 'utf8')).toBe('prior')
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  }
)

describe('terminal protocol admission', () => {
  it('lets the new daemon adopt earlier sessions and keeps same-protocol updates working', () => {
    expect(() => verifyReleaseProtocol({ daemonProtocolVersion: 77 }, 75)).not.toThrow()
    expect(() => verifyReleaseProtocol({ daemonProtocolVersion: 77 }, 77)).not.toThrow()
  })

  it.each([75, undefined, null, '78', 77.5, Number.MAX_SAFE_INTEGER + 1])(
    'keeps live sessions on the installed build for an older or invalid protocol %s',
    (daemonProtocolVersion) => {
      expect(() => verifyReleaseProtocol({ daemonProtocolVersion }, 77)).toThrow()
    }
  )
})
