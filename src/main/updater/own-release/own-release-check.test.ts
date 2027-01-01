import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OWN_VERSION } from '#shared/own-release/own-version'
import { releaseNumber } from '#shared/own-release/release-number'
import type { UpdateStatus } from '#shared/updater/update-status-types'
import { verifyMacReleaseProtocol } from './mac-release-protocol'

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

describe('Mac terminal protocol admission', () => {
  it('lets the new daemon adopt earlier sessions and keeps same-protocol updates working', () => {
    expect(() => verifyMacReleaseProtocol({ daemonProtocolVersion: 77 }, 75)).not.toThrow()
    expect(() => verifyMacReleaseProtocol({ daemonProtocolVersion: 77 }, 77)).not.toThrow()
  })

  it.each([75, undefined, null, '78', 77.5, Number.MAX_SAFE_INTEGER + 1])(
    'keeps live sessions on the installed build for an older or invalid protocol %s',
    (daemonProtocolVersion) => {
      expect(() => verifyMacReleaseProtocol({ daemonProtocolVersion }, 77)).toThrow()
    }
  )
})
