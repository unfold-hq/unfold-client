import { useState } from 'react'
import { Ellipsis, EyeOff, FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  DropdownMenuPointAnchor,
  type MenuAnchorPoint
} from '@/components/ui/dropdown-menu-point-anchor'
import { useTranslate } from '@/i18n/use-translate'
import { addFolder } from './find-folder'
import { takeOffList } from './listed-in-unfold'
import type { UnfoldProject } from './project-rows'
import { ROW_MENU_CLASS } from './row-menu-class'

/** What a project with a folder has in its menu, for one that is only in Unfold yet. */
export function FolderlessRowMenu({
  unfold,
  children
}: {
  unfold: UnfoldProject
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [point, setPoint] = useState<MenuAnchorPoint | null>(null)
  return (
    <div
      className="relative"
      onContextMenu={(event) => {
        event.preventDefault()
        setPoint({ x: event.clientX, y: event.clientY })
        setOpen(true)
      }}
    >
      {children}
      <DropdownMenu
        modal={false}
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          setPoint(null)
        }}
      >
        {point ? (
          <DropdownMenuPointAnchor {...point} />
        ) : (
          <span className={ROW_MENU_CLASS}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                className="size-5"
                aria-label={t('unfold.projects.actions', 'Project actions for {{name}}', {
                  name: unfold.name
                })}
              >
                <Ellipsis className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </span>
        )}
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onSelect={() => addFolder(unfold)}>
            <FolderOpen />
            {t('unfold.folder.choose', 'Choose its folder')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => takeOffList(unfold)}>
            <EyeOff />
            {t('unfold.projects.takeOff', 'Take off this list')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
