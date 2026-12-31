import type { CSSProperties } from 'react'
import { Send } from 'lucide-react'
import { useElementSize } from '@/hooks/use-element-size'
import { cn } from '@/lib/class-names'
import { glideFor, type FlightKind, type Glide } from './glide'

const LABELLED = 5

/** One plane: work on its way in, or work that still waits for a person's yes. */
export type Flight = { id: string; title: string; words: string; kind: FlightKind }

const COLOR: Record<FlightKind, string> = {
  idle: 'text-muted-foreground',
  chosen: 'text-foreground',
  flying: 'text-foreground',
  landing: 'text-foreground',
  landed: 'text-muted-foreground',
  round: 'text-status-warning-foreground'
}

const IN_LINE: readonly FlightKind[] = ['landing', 'flying', 'chosen', 'idle']

/** The place of each plane among those it shares its part of the path with. */
function placesOf(flights: readonly Flight[]): Map<string, { index: number; of: number }> {
  const line = IN_LINE.flatMap((kind) => flights.filter((flight) => flight.kind === kind))
  const groups = [
    line,
    flights.filter(({ kind }) => kind === 'landed'),
    flights.filter(({ kind }) => kind === 'round')
  ]
  return new Map(
    groups.flatMap((group) => group.map(({ id }, index) => [id, { index, of: group.length }]))
  )
}

function onPath(glide: Glide, kind: FlightKind, distance: number): CSSProperties {
  return {
    offsetPath: `path('${kind === 'round' ? glide.round : glide.down}')`,
    offsetDistance: `${distance}px`
  }
}

/** The planes on their way down to the branch: one lands at a time, and what does not fit goes round. */
export function LandingSky({
  flights,
  into
}: {
  flights: readonly Flight[]
  into: string
}): React.JSX.Element {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const glide = size && size.width > 0 ? glideFor(size.width, size.height) : null
  const places = placesOf(flights)
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-landing-sky=""
      className="relative h-64 w-full shrink-0 overflow-hidden text-muted-foreground select-none @max-xs:hidden"
    >
      {glide ? (
        <>
          <svg className="absolute inset-0 size-full" fill="none" stroke="currentColor">
            <path d={glide.down} strokeWidth="1" strokeDasharray="1 7" opacity="0.7" />
            {flights.some(({ kind }) => kind === 'round') ? (
              <path d={glide.round} strokeWidth="1" strokeDasharray="1 7" opacity="0.4" />
            ) : null}
            <path
              d={`M${glide.runway.from} ${glide.runway.y + 13}H${glide.runway.to}`}
              strokeWidth="1.5"
            />
            <path
              d={`M${glide.runway.from + 6} ${glide.runway.y + 19}H${glide.runway.to}`}
              strokeWidth="1"
              strokeDasharray="10 12"
              opacity="0.4"
            />
          </svg>
          <span
            className="absolute font-mono text-2xs"
            style={{ left: glide.runway.from, top: glide.runway.y + 23 }}
          >
            {into}
          </span>
          {flights.map((flight) => {
            const { index, of } = places.get(flight.id) ?? { index: 0, of: 1 }
            return (
              <Plane
                key={flight.id}
                flight={flight}
                labelled={index < LABELLED}
                style={onPath(glide, flight.kind, glide.at(flight.kind, index, of))}
              />
            )
          })}
        </>
      ) : null}
    </div>
  )
}

function Plane({
  flight: { title, words, kind },
  labelled,
  style
}: {
  flight: Flight
  labelled: boolean
  style: CSSProperties
}): React.JSX.Element {
  return (
    <>
      <span
        data-landing-plane={kind}
        style={style}
        className={cn('absolute', COLOR[kind], kind === 'idle' && 'opacity-50')}
      >
        <Send className="size-5 fill-chat-pane" />
      </span>
      <span
        data-landing-label={kind}
        style={style}
        className={cn(
          'absolute flex w-36 min-w-0 flex-col text-2xs leading-4 @lg:w-44 @2xl:w-52',
          kind === 'round' && 'text-right',
          (!labelled || kind === 'landed') && 'opacity-0'
        )}
      >
        <span className={cn('truncate', kind !== 'idle' && 'font-medium text-foreground')}>
          {title}
        </span>
        <span className="truncate">{words}</span>
      </span>
    </>
  )
}
