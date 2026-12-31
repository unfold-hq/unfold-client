import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { MobilePane } from './MobilePane'
import { RemoteMobilePairingPane } from './pairing/RemoteMobilePairingPane'
import { SettingsHostScopeUnavailableNotice } from '../host-scope/SettingsHostScopePicker'
import {
  LOCAL_SETTINGS_HOST_SCOPE,
  type SettingsHostScope
} from '@/runtime/hosts/selection/settings-host-scope'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import {
  getMobileOverviewSearchEntry,
  getMobileSidebarShortcutSearchEntry
} from './mobile-settings-search'
import { useTranslate } from '@/i18n/use-translate'
import { canPhonesSignInToOpen } from '../../../../../shared/orca-profiles/phone-sign-in-availability'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { appStoreActions } from '@/store/actions'
import { PHONE_APP_PAGE_URL } from '../../../../../shared/app-lifecycle/identity/phone-app'

export function MobileSettingsPane({
  hostScope = LOCAL_SETTINGS_HOST_SCOPE
}: {
  hostScope?: SettingsHostScope
}): React.JSX.Element {
  const t = useTranslate()
  const showMobileButton = useAppStoreKey(
    'settings',
    (settings) => settings?.showMobileButton === true
  )
  const updateSettings = appStoreActions.updateSettings
  const remoteEnvironmentId =
    hostScope.target.kind === 'environment' && !isPairedWebClientWindow()
      ? hostScope.target.environmentId
      : null

  const phonesSignIn =
    useAppStoreKey('orcaProfileAuthStatus', canPhonesSignInToOpen) &&
    remoteEnvironmentId === null &&
    !isPairedWebClientWindow()

  return (
    <div className="space-y-10">
      <SettingsGroup>
        <SearchableSetting
          title={t('auto.components.settings.MobileSettingsPane.e7a3ae8c4e', 'Mobile')}
          description={t(
            'auto.components.settings.MobileSettingsPane.174f4a3c6d',
            'Control terminals and agents from your phone.'
          )}
          keywords={getMobileOverviewSearchEntry().keywords}
          className="py-3"
        >
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              {t(
                'auto.components.settings.MobileSettingsPane.installOnAndroid',
                'Install Unfold Remote on your Android phone from'
              )}{' '}
              <button
                type="button"
                onClick={(event) => openAppHttpLink(PHONE_APP_PAGE_URL, { event })}
                className="cursor-pointer underline underline-offset-2 hover:text-foreground"
              >
                {t('auto.components.settings.MobileSettingsPane.downloadPage', 'its download page')}
              </button>
              {phonesSignIn
                ? t(
                    'auto.components.settings.MobileSettingsPane.signInOutro',
                    ', then sign in or pair below.'
                  )
                : t(
                    'auto.components.settings.MobileSettingsPane.installOutro',
                    ', then pair below.'
                  )}
            </p>
            {phonesSignIn ? (
              <p className="text-foreground/80">
                {t(
                  'auto.components.settings.MobileSettingsPane.accountAccessNote',
                  'Phones signed in to your account can open this computer.'
                )}
              </p>
            ) : null}
          </div>
        </SearchableSetting>

        <SearchableSetting
          title={t(
            'auto.components.settings.MobileSettingsPane.49089c92b3',
            'Show Unfold Remote button'
          )}
          description={t(
            'auto.components.settings.MobileSettingsPane.682293cadf',
            'Show the Unfold Remote button at the top of the left sidebar.'
          )}
          keywords={getMobileSidebarShortcutSearchEntry().keywords}
        >
          {/* Why: the in-page removal toast points users to Settings > Mobile. */}
          <SettingsSwitchRow
            label={t(
              'auto.components.settings.MobileSettingsPane.49089c92b3',
              'Show Unfold Remote button'
            )}
            description={t(
              'auto.components.settings.MobileSettingsPane.d4f2b65f30',
              'Show the Unfold Remote shortcut in the sidebar.'
            )}
            checked={showMobileButton}
            onChange={() => updateSettings({ showMobileButton: !showMobileButton })}
          />
        </SearchableSetting>
      </SettingsGroup>

      <SettingsGroup>
        {remoteEnvironmentId !== null ? (
          !hostScope.available ? (
            <div className="py-4">
              <SettingsHostScopeUnavailableNotice />
            </div>
          ) : (
            <RemoteMobilePairingPane
              key={remoteEnvironmentId}
              environmentId={remoteEnvironmentId}
            />
          )
        ) : (
          <MobilePane />
        )}
      </SettingsGroup>
    </div>
  )
}
