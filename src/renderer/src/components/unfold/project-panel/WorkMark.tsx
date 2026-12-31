import { Check, User } from 'lucide-react'
import { cn } from '@/lib/class-names'
import type { ProjectWorkGroup } from '#shared/unfold/unfold-contract'

const DOT: Record<Exclude<ProjectWorkGroup['key'], 'done'>, string> = {
  waiting: 'bg-status-warning',
  review: 'bg-foreground',
  working: 'bg-status-success motion-safe:animate-pulse'
}

/** Where a piece of work stands, beside its title; the heading above says it in words. */
export function WorkMark({
  group,
  byPerson
}: {
  group: ProjectWorkGroup['key']
  byPerson: boolean
}): React.JSX.Element {
  return (
    <span aria-hidden="true" className="flex h-4 w-3.5 shrink-0 items-center justify-center">
      {group === 'done' ? (
        <Check className="size-3 text-muted-foreground" />
      ) : byPerson && group === 'working' ? (
        <User className="size-3 text-muted-foreground" />
      ) : (
        <span className={cn('size-1.5 rounded-full', DOT[group])} />
      )}
    </span>
  )
}
