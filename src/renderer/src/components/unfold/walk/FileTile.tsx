import { Check, Eye } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ChangeLine } from '#shared/unfold/unfold-contract'
import { folderOf, nameOf, type WalkStop } from './walk-stops'

const LINES_DRAWN = 22
const WIDEST = 88

const BAR: Record<ChangeLine['kind'], string> = {
  was: 'bg-(--diff-removed)/70',
  is: 'bg-(--diff-added)/75',
  around: 'bg-muted-foreground/25'
}

function barOf({ text }: ChangeLine): CSSProperties {
  const from = text.length - text.trimStart().length
  const wide = Math.max(3, Math.min(WIDEST, text.trimEnd().length) - from)
  return {
    marginLeft: `${(Math.min(from, 40) / WIDEST) * 100}%`,
    width: `${(wide / WIDEST) * 100}%`
  }
}

/** A changed file from far away: every line a stroke as long as the line. A press goes to it. */
export function FileTile({
  stops,
  seen,
  onOpen
}: {
  stops: readonly WalkStop[]
  seen: boolean
  onOpen: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [first] = stops
  if (!first) {
    return null
  }
  const { file, look } = first
  const lines = stops.flatMap(({ places }) => places.flatMap((place) => place.lines))
  return (
    <button
      type="button"
      data-walk-key={file.path}
      onClick={onOpen}
      aria-label={t('unfold.walk.openFile', 'Go to {{file}}', { file: file.path })}
      className="group/tile flex h-40 min-w-0 cursor-pointer flex-col gap-2.5 overflow-hidden rounded-xl border border-border bg-background p-3 text-left outline-none hover:border-muted-foreground/40 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex w-full min-w-0 shrink-0 items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-xs text-foreground">
            {nameOf(file.path)}
          </span>
          <span className="block truncate text-2xs text-muted-foreground">
            {folderOf(file.path) || ' '}
          </span>
        </span>
        {look && !seen ? <Eye aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" /> : null}
        {seen ? (
          <Check
            aria-label={t('unfold.walk.seen', 'Seen')}
            className="mt-0.5 size-3.5 shrink-0 text-status-success"
          />
        ) : null}
        <span className="shrink-0 text-2xs leading-4 tabular-nums">
          {file.added ? <span className="text-chat-diff-added">+{file.added}</span> : null}{' '}
          {file.removed ? <span className="text-chat-diff-removed">−{file.removed}</span> : null}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="flex min-h-0 w-full flex-1 flex-col gap-0.75 overflow-hidden mask-b-from-70%"
      >
        {lines.slice(0, LINES_DRAWN).map((line, index) => (
          <span
            key={index}
            style={barOf(line)}
            className={cn('h-1 shrink-0 rounded-full', line.text.trim() ? BAR[line.kind] : '')}
          />
        ))}
      </span>
    </button>
  )
}
