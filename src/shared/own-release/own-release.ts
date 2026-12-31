import { OWN_VERSION } from './own-version'
import { releaseNumber } from './release-number'

const ALPHA = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})-alpha\.([1-9]\d{0,8})$/

export function releaseUrlFor(version: string): string {
  return ALPHA.test(version)
    ? 'https://unfoldhq.dev/updates/desktop/alpha.json'
    : 'https://unfoldhq.dev/desktop/download/release.json'
}

export const OWN_RELEASE_URL = releaseUrlFor(OWN_VERSION)

export type OwnRelease = { version: string; build: number }

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,5}$/

export function readOwnRelease(value: unknown, thisApp = OWN_VERSION): OwnRelease | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const { version, build } = value as Record<string, unknown>
  if (ALPHA.test(thisApp)) {
    if (
      !('channel' in value) ||
      value.channel !== 'alpha' ||
      typeof version !== 'string' ||
      !ALPHA.test(version)
    ) {
      return null
    }
    return { version, build: releaseNumber(version) }
  }
  if (typeof version !== 'string' || !VERSION.test(version)) {
    return null
  }
  return typeof build === 'number' && Number.isSafeInteger(build) ? { version, build } : null
}

export function isNewerThanThisApp(release: OwnRelease, thisApp = OWN_VERSION): boolean {
  const installed = ALPHA.exec(thisApp)
  if (installed) {
    const offered = ALPHA.exec(release.version)
    if (!offered) {
      return false
    }
    for (let i = 1; i < installed.length; i++) {
      const difference = Number(offered[i]) - Number(installed[i])
      if (difference !== 0) {
        return difference > 0
      }
    }
    return false
  }
  if (ALPHA.test(release.version)) {
    return false
  }
  return release.build > releaseNumber(thisApp)
}
