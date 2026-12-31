import { OWN_VERSION } from './own-version'
import { releaseNumber } from './release-number'

export const OWN_RELEASE_URL = 'https://unfoldhq.dev/desktop/download/release.json'

export type OwnRelease = { version: string; build: number }

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,5}$/

export function readOwnRelease(value: unknown): OwnRelease | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const { version, build } = value as Record<string, unknown>
  if (typeof version !== 'string' || !VERSION.test(version)) {
    return null
  }
  return typeof build === 'number' && Number.isSafeInteger(build) ? { version, build } : null
}

export function isNewerThanThisApp(release: OwnRelease, thisApp = OWN_VERSION): boolean {
  return release.build > releaseNumber(thisApp)
}
