import { getVersionChannel, MAIN_RELEASE_REPO } from '#shared/updater/release-channel'

export type ReleaseAssetPolicyChannel = 'next' | 'stable'

export type ReleaseAssetPolicyParse<P> = { ok: true; policy: P } | { ok: false; error: string }

/** A JSON policy fetched from a GitHub release asset or raw repo URL, shared or channel-specific. */
export type ReleaseAssetPolicySpec<P extends { revision: number }> = {
  /** Log prefix and file stem, e.g. `wsl-hosts-policy`. */
  name: string
  maxBytes: number
  parse: (text: string) => ReleaseAssetPolicyParse<P>
} & (
  | {
      /** A fixed tag shares the policy and cache between stable and prerelease builds. */
      releaseTag: string | ((channel: ReleaseAssetPolicyChannel) => string)
      assetName: string
      assetUrl?: undefined
    }
  | {
      /** Direct policy URL (e.g. raw.githubusercontent.com); a function scopes the cache per channel. */
      assetUrl: string | ((channel: ReleaseAssetPolicyChannel) => string)
      releaseTag?: undefined
      assetName?: undefined
    }
)

export function releaseAssetPolicyChannelForAppVersion(
  appVersion: string
): ReleaseAssetPolicyChannel | null {
  const channel = getVersionChannel(appVersion)
  if (!channel) {
    return null
  }
  return channel === 'stable' ? 'stable' : 'next'
}

// A fixed CDN/release-asset URL: no API rate limit, and stable can be switched apart from prereleases.
export function releaseAssetPolicyDownloadUrl<P extends { revision: number }>(
  spec: ReleaseAssetPolicySpec<P>,
  channel: ReleaseAssetPolicyChannel
): string {
  if (spec.assetUrl !== undefined) {
    return typeof spec.assetUrl === 'string' ? spec.assetUrl : spec.assetUrl(channel)
  }
  const tag = typeof spec.releaseTag === 'string' ? spec.releaseTag : spec.releaseTag(channel)
  return `https://github.com/${MAIN_RELEASE_REPO}/releases/download/${tag}/${spec.assetName}`
}

// Shared userData must not apply a prerelease-only switch to stable builds.
export function releaseAssetPolicyCacheFileName<P extends { revision: number }>(
  spec: ReleaseAssetPolicySpec<P>,
  channel: ReleaseAssetPolicyChannel
): string {
  const isShared =
    spec.assetUrl !== undefined
      ? typeof spec.assetUrl === 'string'
      : typeof spec.releaseTag === 'string'
  return isShared ? `${spec.name}.json` : `${spec.name}-${channel}.json`
}

export function readCachedReleaseAssetPolicy<P extends { revision: number }>(
  _spec: ReleaseAssetPolicySpec<P>,
  _userDataPath: string,
  _appVersion: string
): P | null {
  return null
}

export async function readCachedReleaseAssetPolicyAsync<P extends { revision: number }>(
  _spec: ReleaseAssetPolicySpec<P>,
  _userDataPath: string,
  _appVersion: string
): Promise<P | null> {
  return null
}

export type ReleaseAssetPolicyLiveUpdateDeps<P> = {
  userDataPath: string
  appVersion: string
  /** Unpackaged dev and test runs never download. */
  isPackaged: boolean
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  /**
   * Each successful download, with the policy now in force (the newer of it and the cache) and
   * what the download itself held, which may be older.
   */
  onFetched?: (policy: P, downloaded: P) => void
  /** Each failed download: `unavailable` (network, HTTP, unpublished) or `rejected` (unparseable). */
  onFailed?: (reason: 'unavailable' | 'rejected') => void
}

export class ReleaseAssetPolicyLiveUpdater<P extends { revision: number }> {
  constructor(_spec: ReleaseAssetPolicySpec<P>, _deps: ReleaseAssetPolicyLiveUpdateDeps<P>) {}

  async start(): Promise<void> {}

  stop(): void {}

  lastFetched(): { policy: P; downloaded: P; at: number } | null {
    return null
  }

  async newestKnown(): Promise<P | null> {
    return null
  }

  async refresh(): Promise<void> {}
}
