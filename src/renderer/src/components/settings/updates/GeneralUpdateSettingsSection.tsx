import type React from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { OWN_BUILD_LABEL } from '#shared/own-release/own-version'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { getBuiltInAppIconUrl } from '../appearance/app-icon-urls'
import { OwnReleaseSetting } from './OwnReleaseSetting'
import { getCheckForUpdatesSearchEntry } from './updates-search'

export function GeneralUpdateSettingsSection({
  headerAction
}: { headerAction?: React.ReactNode } = {}): React.JSX.Element {
  const t = useTranslate()
  const appIcon = useAppStoreKey('settings', (settings) => settings?.appIcon)
  const version = t('settings.general.about.version', 'Unfold {{version}}', {
    version: OWN_BUILD_LABEL
  })
  return (
    <SettingsGroup
      key="updates"
      title={t('menu.about', 'About Unfold')}
      action={headerAction ? <div className="pe-2">{headerAction}</div> : undefined}
    >
      <SearchableSetting title={version} keywords={getCheckForUpdatesSearchEntry().keywords}>
        <div className="flex items-center gap-x-3 text-sm font-medium">
          <img
            src={getBuiltInAppIconUrl(appIcon)}
            alt=""
            aria-hidden
            className="size-7 rounded-md"
          />
          {version}
        </div>
      </SearchableSetting>
      <OwnReleaseSetting />
    </SettingsGroup>
  )
}
