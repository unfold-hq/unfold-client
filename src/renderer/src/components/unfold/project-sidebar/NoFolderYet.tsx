import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useUnfoldAnswer } from '../connection/use-unfold-answer'
import { ChooseFolderButton } from './ChooseFolderButton'
import { cloneCode } from './find-folder'
import type { UnfoldProject } from './project-rows'

/** Where the sessions of a project of Unfold stand once its code is on this computer. */
export function NoFolderYet({ unfold }: { unfold: UnfoldProject }): React.JSX.Element {
  const t = useTranslate()
  const { output } = useUnfoldAnswer('start-form', undefined)
  const repositories = output?.projects.find(({ id }) => id === unfold.id)?.repositories ?? []
  return (
    <div className="flex flex-col items-start gap-2.5 px-3.5 py-1 text-xs leading-relaxed text-muted-foreground">
      <p>
        {t(
          'unfold.folder.none',
          'You see its work and tickets on the right. To work on the code yourself, say where it is on this computer.'
        )}
      </p>
      {repositories.length > 0 ? (
        <p className="max-w-full truncate font-mono text-2xs" title={repositories.join(', ')}>
          {repositories.join(', ')}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        <ChooseFolderButton unfold={unfold} />
        <Button variant="ghost" size="xs" onClick={cloneCode}>
          {t('unfold.folder.clone', 'Clone it')}
        </Button>
      </div>
    </div>
  )
}
