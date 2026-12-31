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
  if (here.choices.length === 0) {
    return (
      <PanelNotice title={t('unfold.choice.none', 'Unfold has no project yet')}>
        {t(
          'unfold.choice.noneHint',
          'Make a project in Unfold with this repository, and it stands here.'
        )}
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
        {here.choices.map((choice) => (
          <Button
            key={choice.id}
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => onChoose(choice.id)}
          >
            {choice.name}
          </Button>
        ))}
        {onCancel ? (
          <Button variant="ghost-muted" size="sm" className="justify-start" onClick={onCancel}>
            {t('unfold.choice.keep', 'Keep it as it is')}
          </Button>
        ) : (
          <Button
            variant="ghost-muted"
            size="sm"
            className="justify-start"
            onClick={() => onChoose(STANDS_ALONE)}
          >
            {t('unfold.choice.alone', 'None of these')}
          </Button>
        )}
      </div>
    </div>
  )
}
