import { cn } from '@/lib/class-names'

/** How much of what an agent needs is known, as a ring that closes. It breathes while the chat is read. */
export function KnownRing({
  known,
  of,
  reading
}: {
  known: number
  of: number
  reading: boolean
}): React.JSX.Element {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={cn(
        'size-4 shrink-0 -rotate-90 fill-none',
        reading && 'animate-pulse motion-reduce:animate-none'
      )}
    >
      <circle cx="10" cy="10" r="8" strokeWidth="2.5" className="stroke-border" />
      <circle
        cx="10"
        cy="10"
        r="8"
        strokeWidth="2.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={100 - (known / of) * 100}
        className={cn(
          'stroke-foreground transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none',
          known === 0 && 'opacity-0'
        )}
      />
    </svg>
  )
}
