import type { PluginInstallSource } from '#shared/plugins/installation/plugin-install-lockfile'
import {
  isOfficialMarketplaceGitSource,
  isOfficialOrganizationGitSource,
  isReservedPluginIdentity
} from '#shared/plugins/catalog/plugin-marketplace'

export function pluginInstallTrustError(
  pluginKey: string,
  source: PluginInstallSource
): string | null {
  if (source.kind === 'bundled') {
    return source.bundleId === pluginKey ? null : 'a bundled plugin must carry its own name'
  }
  if (!isReservedPluginIdentity(pluginKey)) {
    return null
  }
  // Why the catalog and not the repository: a direct Git URL or another catalog could point
  // at any unfold-hq repository, including one never meant to ship.
  return source.kind === 'marketplace' &&
    isOfficialMarketplaceGitSource(source.marketplace.url) &&
    isOfficialOrganizationGitSource(source.plugin.url)
    ? null
    : `${pluginKey} uses a name reserved for official Unfold plugins; Unfold installs it only from its official catalog`
}
