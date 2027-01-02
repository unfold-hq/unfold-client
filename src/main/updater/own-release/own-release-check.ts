import { app, powerMonitor, shell } from 'electron'
import { OWN_PAGE_URL } from '#shared/own-release/own-links'
import {
  isNewerThanThisApp,
  OWN_RELEASE_URL,
  readOwnRelease,
  type OwnRelease
} from '#shared/own-release/own-release'
import type { UpdateStatus } from '#shared/updater/update-status-types'
import { updaterCodedMessage } from '#shared/updater/updater-failure-copy'
import { ReleaseProtocolError } from './release-protocol'
import { translateMain } from '../../i18n/main-i18n'
import { mainSessionFetch } from '../../network/main-session-fetch'

const DAY_MS = 24 * 60 * 60 * 1000
const RETRY_MS = 60 * 60 * 1000
const ANSWER_WITHIN_MS = 10_000

async function fetchOwnRelease(): Promise<OwnRelease> {
  const response = await mainSessionFetch(OWN_RELEASE_URL, {
    signal: AbortSignal.timeout(ANSWER_WITHIN_MS)
  })
  if (!response.ok) {
    throw new Error(`${OWN_RELEASE_URL} answered ${response.status}`)
  }
  const release = readOwnRelease(await response.json())
  if (!release) {
    throw new Error(`${OWN_RELEASE_URL} holds no release`)
  }
  return release
}

export class OwnReleaseCheck {
  private timer: ReturnType<typeof setTimeout> | null = null
  private nextCheckAt = 0
  private isStarted = false
  private isRunning = false
  private isPersonWaiting = false

  constructor(
    private readonly updater: {
      isWanted: () => boolean
      automatic?: () => boolean
      delayDays?: () => number
      currentStatus: () => UpdateStatus
      sendStatus: (status: UpdateStatus) => void
    }
  ) {}

  private windowsDirectory?: string

  start(windowsDirectory?: string): void {
    this.windowsDirectory = windowsDirectory
    if (this.isStarted) {
      return
    }
    this.isStarted = true
    powerMonitor.on('resume', () => this.checkWhenDue())
    app.on('browser-window-focus', () => this.checkWhenDue())
    this.checkWhenDue()
  }

  applySetting(): void {
    if (this.isStarted) {
      this.nextCheckAt = 0
      this.checkWhenDue()
    }
  }

  async checkForPerson(): Promise<void> {
    this.isPersonWaiting = true
    this.updater.sendStatus({ state: 'checking', userInitiated: true })
    await this.check()
  }

  openPageForOffer(): boolean {
    const status = this.updater.currentStatus()
    if (status.state !== 'available' || !status.opensDownloadPage) {
      return false
    }
    void shell.openExternal(OWN_PAGE_URL)
    return true
  }

  private checkWhenDue(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (!this.isStarted || !this.updater.isWanted()) {
      return
    }
    if (Date.now() < this.nextCheckAt) {
      this.timer = setTimeout(() => this.checkWhenDue(), this.nextCheckAt - Date.now())
      return
    }
    void this.check()
  }

  private async check(): Promise<void> {
    if (this.isRunning) {
      return
    }
    this.isRunning = true
    this.nextCheckAt = Date.now() + DAY_MS
    try {
      if (app.isPackaged) {
        const { offerDesktopUpdate } = await import('./desktop-restart')
        const result = await offerDesktopUpdate(
          this.isPersonWaiting,
          this.updater.isWanted,
          this.updater.automatic ?? (() => false),
          this.updater.delayDays?.() ?? 0,
          this.windowsDirectory
        )
        if (result === 'unsupported') {
          this.publish(await fetchOwnRelease())
          return
        }
        this.nextCheckAt =
          Date.now() + (result === 'busy' ? 5 * 60_000 : result === 'later' ? DAY_MS : RETRY_MS)
        if (this.isPersonWaiting) {
          this.updater.sendStatus(
            result === 'current'
              ? { state: 'not-available', userInitiated: true }
              : { state: 'idle' }
          )
        }
        return
      }
      this.publish(await fetchOwnRelease())
    } catch (error) {
      this.nextCheckAt = Date.now() + RETRY_MS
      console.warn('[own-release] could not look for a new version:', error)
      if (error instanceof ReleaseProtocolError) {
        this.updater.sendStatus({
          state: 'error',
          ...updaterCodedMessage('daemonProtocolDowngrade'),
          userInitiated: this.isPersonWaiting,
          retryable: false
        })
      } else {
        this.publishFailure()
      }
    } finally {
      this.isRunning = false
      this.isPersonWaiting = false
      this.checkWhenDue()
    }
  }

  private publish(release: OwnRelease): void {
    if (isNewerThanThisApp(release)) {
      this.updater.sendStatus({
        state: 'available',
        version: release.version,
        changelog: null,
        releaseUrl: OWN_PAGE_URL,
        opensDownloadPage: true
      })
    } else if (this.isPersonWaiting) {
      this.updater.sendStatus({ state: 'not-available', userInitiated: true })
    }
  }

  private publishFailure(): void {
    if (this.isPersonWaiting) {
      this.updater.sendStatus({
        state: 'error',
        message: translateMain(
          'ownRelease.checkFailed',
          'Unfold could not check or prepare the update. Try again later.'
        ),
        userInitiated: true
      })
    }
  }
}
