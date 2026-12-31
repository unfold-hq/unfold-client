import { openUnfoldPanel } from '../connection/unfold-panel-route'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectHere } from '#shared/unfold/unfold-contract'
import { PanelNotice } from './PanelNotice'
import { STANDS_ALONE } from './unfold-project-of'

/** Asked once, and only when the repository alone does not say it. */
export function ProjectChoice({
  name,
  here,
  onChoose,
  onCancel
}: {
  name: string
  here: ProjectHere
  onChoose: (id: string) => void
  onCancel?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const servers = (
    <Button size="sm" variant="ghost" onClick={() => void openUnfoldPanel()}>
      {t('unfold.servers', 'Manage Unfold servers')}
    </Button>
  )
  if (here.choices.length === 0) {
    return (
      <PanelNotice title={t('unfold.choice.none', 'Unfold has no project yet')}>
        {t(
          'unfold.choice.noneHint',
          'Make a project in Unfold with this repository, and it stands here.'
        )}
        {servers}
      </PanelNotice>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-sleek">
      <PanelNotice
        title={t('unfold.choice.title', 'Which project is {{name}} in Unfold?', { name })}
      >
        {t('unfold.choice.hint', 'The app remembers it.')}
      </PanelNotice>
      <div className="flex flex-col gap-0.5 px-1.5 pb-3">
        {servers}
        {here.choices.map((choice, index) => (
          <div key={choice.id} className="flex flex-col">
            {choice.server && choice.server !== here.choices[index - 1]?.server ? (
              <div className="px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground wrap-anywhere">
                {new URL(choice.server).host}
              </div>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="h-auto justify-start whitespace-normal text-left wrap-anywhere"
              onClick={() => onChoose(choice.id)}
            >
              {choice.name}
            </Button>
          </div>
        ))}
        {onCancel ? (
          <Button
            variant="ghost-muted"
            size="sm"
            className="h-auto justify-start whitespace-normal text-left wrap-anywhere"
            onClick={onCancel}
          >
            {t('unfold.choice.keep', 'Keep it as it is')}
          </Button>
        ) : (
          <Button
            variant="ghost-muted"
            size="sm"
            className="h-auto justify-start whitespace-normal text-left wrap-anywhere"
            onClick={() => onChoose(STANDS_ALONE)}
          >
            {t('unfold.choice.alone', 'None of these')}
          </Button>
        )}
      </div>
    </div>
  )
}
