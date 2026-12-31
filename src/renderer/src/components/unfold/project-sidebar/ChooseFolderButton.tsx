import { FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { addFolder } from './find-folder'
import type { UnfoldProject } from './project-rows'

/** Asks where the code of a project of Unfold is on this computer. */
export function ChooseFolderButton({ unfold }: { unfold: UnfoldProject }): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button variant="outline" size="xs" onClick={() => addFolder(unfold)}>
      <FolderOpen />
      {t('unfold.folder.choose', 'Choose its folder')}
    </Button>
  )
}
