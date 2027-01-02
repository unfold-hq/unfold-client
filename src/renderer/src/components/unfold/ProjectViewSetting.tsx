import { changeDesktopChoice, useDesktopMeasurements } from './desktop-measurements'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { projectViewUpdate, showsProjectView } from '#shared/unfold/project-view-settings'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

function SettingSwitch({
  title,
  text,
  checked,
  disabled,
  onChange
}: {
  title: string
  text: string
  disabled?: boolean
  checked: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 shrink space-y-0.5">
        <Label>{title}</Label>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
      <Switch
        disabled={disabled ?? false}
        aria-label={title}
        checked={checked}
        onCheckedChange={onChange}
      />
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
  const channels = useDesktopMeasurements()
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
      {channels.map((channel) => (
        <div key={channel.account.server}>
          <SettingSwitch
            title={t(
              'unfold.measure.title',
              'Share desktop performance with {{server}} as {{user}}',
              { server: channel.account.server, user: channel.account.user }
            )}
            text={t(
              'unfold.measure.detail',
              'Share action names, outcomes and timings without content or paths. With multiple servers, only actions in this server’s projects count. Turning this off deletes your measurements here.'
            )}
            disabled={!channel.choice}
            checked={channel.choice?.enabled === true}
            onChange={(enabled) => changeDesktopChoice(channel, enabled)}
          />
          {!channel.choice && !channel.failed && (
            <p role="status">{t('unfold.measure.busy', 'Checking your choice…')}</p>
          )}
          {channel.failed && (
            <button
              type="button"
              className="text-sm underline"
              onClick={() => changeDesktopChoice(channel)}
            >
              {t('unfold.measure.retry', 'Could not confirm your choice. Retry')}
            </button>
          )}
        </div>
      ))}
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
