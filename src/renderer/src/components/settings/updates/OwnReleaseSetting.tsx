import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  automaticUpdateSettingsForMode,
  resolveAutomaticUpdateMode
} from '#shared/updater/automatic-update-mode'
import { Button } from '../../ui/button'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { getCheckForUpdatesSearchEntry } from './updates-search'

export function OwnReleaseSetting(): React.JSX.Element {
  const t = useTranslate()
  const isOn = useAppStoreKey(
    'settings',
    (settings) => resolveAutomaticUpdateMode(settings) !== 'off'
  )
  const updateSettings = appStoreActions.updateSettingsOrThrow
  const [saving, setSaving] = useState(false)
  const title = t('ownRelease.setting', 'Look for new versions')
  const description =
    window.api.platform.get().platform === 'darwin' && window.api.platform.get().arch === 'arm64'
      ? t(
          'ownRelease.macUpdates',
          'When installed in Applications, Unfold downloads published versions, including pre-releases, and asks before reopening. Updates wait while local work could be interrupted.'
        )
      : t(
          'ownRelease.settingDescription',
          'Unfold asks unfoldhq.dev when it starts and once a day. It never downloads or installs anything by itself.'
        )

  function change(next: boolean): void {
    setSaving(true)
    void updateSettings(automaticUpdateSettingsForMode(next ? 'notify' : 'off'))
      .catch(() => {
        toast.error(t('settings.automaticUpdates.saveFailed', 'Could not save automatic updates.'))
      })
      .finally(() => setSaving(false))
  }

  function checkNow(): void {
    void window.api.updater.check().catch((error: unknown) => {
      toast.error(t('auto.components.UpdateCard.checkFailed', 'Could not check for updates.'), {
        description: readIpcErrorDetail(error)
      })
    })
  }

  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={getCheckForUpdatesSearchEntry().keywords}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={isOn}
        onChange={change}
        disabled={saving}
        note={
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={checkNow}>
            {t('ownRelease.checkNow', 'Check now')}
          </Button>
        }
      />
    </SearchableSetting>
  )
}
