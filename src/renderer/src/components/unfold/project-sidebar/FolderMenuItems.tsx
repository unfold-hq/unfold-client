import { Folder, FolderInput, FolderMinus, FolderPlus } from 'lucide-react'
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectFolder } from '#shared/unfold/project-view-settings'

/** Moving by menu does what dragging does, for the keyboard and for touch. */
export function FolderMenuItems({
  folders,
  folderId,
  onMove,
  onNewFolder
}: {
  folders: readonly ProjectFolder[]
  folderId: string | null
  onMove: (folderId: string | null) => void
  onNewFolder: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>
        <FolderInput />
        {t('unfold.folders.move', 'Move to folder')}
      </ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {folders.map((folder) => (
          <ContextMenuItem
            key={folder.id}
            disabled={folder.id === folderId}
            onSelect={() => onMove(folder.id)}
          >
            <Folder />
            {folder.name}
          </ContextMenuItem>
        ))}
        {folderId ? (
          <ContextMenuItem onSelect={() => onMove(null)}>
            <FolderMinus />
            {t('unfold.folders.takeOut', 'Take out of folder')}
          </ContextMenuItem>
        ) : null}
        {folders.length > 0 ? <ContextMenuSeparator /> : null}
        <ContextMenuItem onSelect={onNewFolder}>
          <FolderPlus />
          {t('unfold.folders.new', 'New folder')}
        </ContextMenuItem>
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
