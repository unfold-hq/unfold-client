import {
  changeDesktopChoice,
  useDesktopChoice,
  useDesktopMeasurements
} from './desktop-measurements'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { projectViewUpdate, showsProjectView } from '#shared/unfold/project-view-settings'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

function SettingSwitch({
  title,
  text,
  checked,
  onChange
}: {
  title: string
  text: string
  checked: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 shrink space-y-0.5">
        <Label>{title}</Label>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
      <Switch aria-label={title} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

export function ProjectViewSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const on = showsProjectView(settings)
  const connected = useDesktopMeasurements()
  const { choice, busy, failed } = useDesktopChoice()
  return (
    <>
      <SettingSwitch
        title={t('unfold.projectView.setting', 'Projects first')}
        text={t(
          'unfold.projectView.settingDescription',
          'The sidebar shows your projects, with the sessions and folders of the project you choose below them. Turning this on also turns on the unified sidebar.'
        )}
        checked={on}
        onChange={(next) => void updateSettings(projectViewUpdate(next, settings))}
      />
      {connected && (
        <>
          <SettingSwitch
            title={t('unfold.measure.title', 'Share desktop performance with Unfold')}
            text={t(
              'unfold.measure.detail',
              'For this account, send action names, outcomes and timings to your connected server. No content or paths. Turning this off deletes your measurements.'
            )}
            checked={choice?.enabled === true}
            onChange={changeDesktopChoice}
          />
          {busy && <p role="status">{t('unfold.measure.busy', 'Checking your choice…')}</p>}
          {failed && (
            <button
              type="button"
              className="text-sm underline"
              onClick={() => changeDesktopChoice(choice?.enabled !== true)}
            >
              {t('unfold.measure.retry', 'Could not confirm your choice. Retry')}
            </button>
          )}
        </>
      )}
      {on ? (
        <SettingSwitch
          title={t('unfold.plane.setting', 'Plane at the edge of your screen')}
          text={t(
            'unfold.plane.settingDescription',
            'While another app is in front, a small plane waits at the edge of your screen. Drag it onto something, such as a page in your browser, to make a ticket of it or give it to agents.'
          )}
          checked={settings.planeHidden !== true}
          onChange={(next) => void updateSettings({ planeHidden: !next })}
        />
      ) : null}
    </>
  )
}
