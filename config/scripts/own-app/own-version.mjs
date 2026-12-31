import { execFileSync } from 'node:child_process'

const VERSION = /^\d{1,4}\.\d{1,3}\.\d{1,3}(?:-(?:alpha|rc)\.[1-9]\d*)?$/
const BEFORE_THE_FIRST_RELEASE = '0.0.0'

function lastReleaseBehindThisCheckout() {
  try {
    const tag = execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*'], {
      cwd: import.meta.dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    })
    return tag.trim().slice(1)
  } catch {
    return BEFORE_THE_FIRST_RELEASE
  }
}

export function ownVersion(env = process.env) {
  const version = env.UNFOLD_DESKTOP_VERSION || lastReleaseBehindThisCheckout()
  if (!VERSION.test(version)) {
    throw new Error(
      `UNFOLD_DESKTOP_VERSION is "${version}", and a release is named like 0.1.0, 0.1.0-alpha.1 or 0.1.0-rc.1`
    )
  }
  return version
}

export function isReleaseBuild() {
  return Boolean(
    process.env.UNFOLD_DESKTOP_VERSION && process.env.GITHUB_EVENT_NAME !== 'pull_request'
  )
}
