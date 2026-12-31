import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { CollapsedSidebarHeaderSpacer } from '@/app-shell/chrome/CollapsedSidebarHeaderSpacer'
import { Button } from '@/components/ui/button'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** The top of what stands in the middle of the stage: what it is, how it stands, and a way to put it away. */
export function PaneHeader({
  mark,
  title,
  state,
  putAwayLabel,
  onPutAway,
  children
}: {
  mark: ReactNode
  title: string
  state: ReactNode
  putAwayLabel: string
  onPutAway: () => void
  /** Its own buttons, before the one that puts it away. */
  children?: ReactNode
}): React.JSX.Element {
  const sidebarOpen = useAppStoreKey('sidebarOpen')
  return (
    <header className="@container flex h-(--app-header-height) shrink-0 items-center gap-2 border-b border-border pr-2 right-sidebar-header-drag">
      {sidebarOpen ? null : <CollapsedSidebarHeaderSpacer />}
      <span className="ml-3 flex">{mark}</span>
      <h2 className="min-w-0 truncate text-[13px] font-medium text-foreground">{title}</h2>
      {state ? (
        <span className="flex min-w-24 items-center gap-1.5 overflow-hidden text-xs whitespace-nowrap text-muted-foreground @max-sm:hidden">
          {state}
        </span>
      ) : null}
      <span className="ml-auto flex shrink-0 items-center gap-0.5 right-sidebar-header-no-drag">
        {children}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={putAwayLabel}
          title={putAwayLabel}
          onClick={onPutAway}
        >
          <X />
        </Button>
      </span>
    </header>
  )
}
