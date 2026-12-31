import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getOrcaCloudAuthConfig,
  getOrcaPushGatewayUrl
} from './orca-profiles/cloud-auth/profile-cloud-auth-config'
import { resolveArtifactCloudApiUrl } from './artifacts/artifact-cloud-config'
import { submitFeedback } from './ipc/feedback/feedback'
import { turnOffDownloadedRuntime } from './startup/downloaded-runtime-off'
import { resolveConsent } from './telemetry/consent'
import { isTeamUpdatesDisabled } from './updater/releases/updater-release-policy'
import { fetchChangelog } from './updater/releases/updater-changelog'
import { fetchNudge } from './updater/nudges/nudge-campaign'
import {
  ORCA_DESKTOP_BUN_AOT_RUNTIME_ENV,
  resolveDesktopBunAotRuntimePath
} from '#shared/runtime/desktop-bun-aot-runtime'

const SOURCE_ROOTS = ['src/main', 'src/shared', 'src/preload', 'src/cli']

function nonTestSources(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.includes('.test')
    )
    .map((entry) => join(entry.parentPath, entry.name))
}

describe('Unfold without the services of its makers', () => {
  const request = vi.fn(() => Promise.reject(new Error('no request may leave')))

  beforeEach(() => vi.stubGlobal('fetch', request))
  afterEach(() => {
    vi.unstubAllGlobals()
    request.mockClear()
  })

  it('has no account, phone gateway or sharing address', () => {
    expect(getOrcaCloudAuthConfig().configured).toBe(false)
    expect(getOrcaPushGatewayUrl()).toBeNull()
    expect(() => resolveArtifactCloudApiUrl()).toThrow()
  })

  it('never has consent for usage data', () => {
    expect(resolveConsent({ telemetry: { optedIn: true } } as never).effective).toBe('disabled')
  })

  it('never looks for updates', () => {
    expect(isTeamUpdatesDisabled(null as never)).toBe(true)
  })

  it('asks the makers nothing and sends them nothing', async () => {
    await fetchNudge()
    await (fetchChangelog as (...args: unknown[]) => Promise<unknown>)('1.0.0', '1.0.1')
    await (submitFeedback as (args: unknown) => Promise<unknown>)({ feedback: 'text' })
    expect(request).not.toHaveBeenCalled()
  })

  it('runs no runtime downloaded from the makers', () => {
    const env = { [ORCA_DESKTOP_BUN_AOT_RUNTIME_ENV]: '/opt/orca-runtime' }
    expect(resolveDesktopBunAotRuntimePath(env)).toBe('/opt/orca-runtime')
    turnOffDownloadedRuntime(env)
    expect(resolveDesktopBunAotRuntimePath(env)).toBeNull()
  })

  it('loads no analytics package', () => {
    const importing = SOURCE_ROOTS.flatMap(nonTestSources).filter((file) =>
      /from '(posthog|@sentry)|import\('(posthog|@sentry)/.test(readFileSync(file, 'utf8'))
    )
    expect(importing).toEqual([])
  })
})
