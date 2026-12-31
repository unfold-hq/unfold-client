import { FolderPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { addFolder } from './find-folder'

export function AddFolderButton(): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button variant="outline" size="xs" onClick={() => addFolder()}>
      <FolderPlus />
      {t('unfold.sidebar.addFolder', 'Add a folder')}
    </Button>
  )
}
