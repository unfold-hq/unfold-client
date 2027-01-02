import { useContext, type ReactNode } from 'react'
import { Folder } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { ThreadRenameEditorContext } from './ThreadRenameInput'

/** The project or the workspace a thread is in. */
export function ThreadPlace({ icon, name }: { icon?: ReactNode; name: string }): React.JSX.Element {
  return (
    <span aria-hidden className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
      {icon ? <span className="flex w-4 shrink-0 items-center justify-center">{icon}</span> : null}
      <span className="min-w-0 truncate">{name}</span>
    </span>
  )
}

const META_ROW_TONE_CLASS_NAME =
  'text-muted-foreground dark:text-muted-foreground/82 transition-colors duration-150 ease-out motion-reduce:transition-none can-hover:group-hover/compact-agent-row:text-[color-mix(in_srgb,var(--foreground)_55%,var(--muted-foreground))] group-has-[:focus-visible]/compact-agent-row:text-[color-mix(in_srgb,var(--foreground)_55%,var(--muted-foreground))] group-data-[worktree-card-active=primary]/compact-agent-row:text-[color-mix(in_srgb,var(--foreground)_55%,var(--muted-foreground))] group-data-[thread-row-lit]/compact-agent-row:text-[color-mix(in_srgb,var(--foreground)_55%,var(--muted-foreground))] group-data-[state=open]/thread-hover:text-[color-mix(in_srgb,var(--foreground)_55%,var(--muted-foreground))]'

/** A row's words, with its state at the top right and its agent at the bottom right. */
export function ThreadRowLines({
  dense = false,
  title,
  titleClassName,
  above,
  below,
  folderPath,
  marks,
  corner
}: {
  dense?: boolean
  title: string
  titleClassName?: string
  /** A place on its own line over the title; the state moves up beside it. */
  above?: ReactNode
  /** A place on the line under the title. */
  below?: ReactNode
  folderPath?: string
  marks: ReactNode
  corner: ReactNode
}): React.JSX.Element {
  const editor = useContext(ThreadRenameEditorContext)
  const marksBesideTitle = (dense || !!above) && !below && !folderPath
  return (
    <>
      {above ? (
        <div className={cn('mb-1 flex h-5 items-center gap-1.5 text-xs', META_ROW_TONE_CLASS_NAME)}>
          {above}
          {corner}
        </div>
      ) : null}
      <div
        className={cn(
          '@container/thread-title flex items-start gap-1.5',
          dense && 'flex-wrap gap-y-0'
        )}
      >
        <div
          aria-hidden={editor ? undefined : true}
          className={cn(
            'min-w-0 flex-1 text-[13px] leading-5 font-medium break-words text-foreground transition-colors duration-150 ease-out motion-reduce:transition-none',
            !dense && 'line-clamp-2',
            dense && 'flex-[1_1_min-content]',
            titleClassName,
            editor && 'pointer-events-auto relative z-10'
          )}
        >
          {editor ?? title}
        </div>
        {above ? null : (
          <div className={cn('flex shrink-0 text-xs', dense ? 'ml-auto max-w-full' : 'max-w-1/2')}>
            {corner}
          </div>
        )}
        {marksBesideTitle ? (
          <div
            className={cn(
              'flex h-5 shrink-0 items-center gap-1.5 self-end text-xs not-has-[>*:not(:empty)]:-ml-1.5',
              META_ROW_TONE_CLASS_NAME
            )}
          >
            {marks}
          </div>
        ) : null}
      </div>
      {/* A review mark still waiting for its review stays laid out, but takes no line of its own. */}
      {marksBesideTitle ? null : (
        <div
          className={cn(
            'mt-0.5 flex h-4.5 items-center justify-end gap-1.5 text-xs not-has-[>*:not(:empty)]:mt-0 not-has-[>*:not(:empty)]:h-0',
            folderPath && 'h-auto min-h-4.5',
            META_ROW_TONE_CLASS_NAME
          )}
        >
          {folderPath ? (
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span aria-hidden className="flex items-start gap-1.5">
                <Folder className="mt-0.5 size-3.5 shrink-0" />
                <span className="[overflow-wrap:anywhere]">{folderPath}</span>
              </span>
              {below}
            </span>
          ) : (
            below
          )}
          {marks}
        </div>
      )}
    </>
  )
}
