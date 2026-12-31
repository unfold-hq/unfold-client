import { useRef, useState } from 'react'
import {
  DndContext,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapse } from '@/components/ui/collapse'
import { animateListFold } from '@/components/ui/list-fold-transition'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Talk } from '#shared/unfold/talk'
import { PieceCard } from './PieceCard'
import { broughtIn, joined, leftOut, takenApart, withPiece } from './pieces'
import { useSendings } from './send-talk'
import { changeTalk } from './talks'
import type { Standing } from './way'

const PIECES = '[data-talk-pieces]'
const POINTER = { activationConstraint: { distance: 5 } }
const SCROLLS = { threshold: { x: 0, y: 0.15 } }

/** Everything that was said, as pieces of work. */
export function PieceList({
  projectId,
  talk,
  standing,
  lit,
  onLit
}: {
  projectId: string
  talk: Talk
  standing: Standing
  lit: string
  onLit: (id: string) => void
}): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null)
  const sendings = useSendings(({ byPiece }) => byPiece)
  const sensors = useSensors(useSensor(PointerSensor, POINTER))
  const { pieces } = talk
  // What stood here when the pane opened does not come out of the words again.
  const [stood] = useState(() => new Set(pieces.map(({ id }) => id)))
  const change = (next: (talk: Talk) => Talk): void =>
    animateListFold(list.current, () => changeTalk(projectId, next), PIECES, 'data-piece')
  const drop = ({ active, over }: DragEndEvent): void => {
    if (over && over.id !== active.id) {
      change((now) => joined(now, String(active.id), String(over.id)))
    }
  }
  return (
    <div ref={list} data-talk-pieces="" className="flex min-w-0 flex-col gap-2">
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        autoScroll={SCROLLS}
        onDragStart={({ active }) => onLit(String(active.id))}
        onDragEnd={drop}
      >
        <ul className="flex min-w-0 flex-col gap-2">
          {pieces.map((piece, index) => {
            const above = pieces[index - 1]
            return (
              <PieceCard
                key={piece.id}
                piece={piece}
                standing={standing}
                lit={lit === piece.id}
                born={!stood.has(piece.id)}
                sending={sendings[piece.id]}
                onLit={(on) => onLit(on ? piece.id : '')}
                actions={{
                  change: (part) => changeTalk(projectId, (now) => withPiece(now, piece.id, part)),
                  joinAbove: above
                    ? () => change((now) => joined(now, piece.id, above.id))
                    : undefined,
                  takeApart:
                    piece.said.length > 1
                      ? () => change((now) => takenApart(now, piece.id))
                      : undefined,
                  leaveOut: () => change((now) => leftOut(now, piece.id))
                }}
              />
            )
          })}
        </ul>
      </DndContext>
      {talk.out.length > 0 ? (
        <LeftOut out={talk.out} onBringIn={(text) => change((now) => broughtIn(now, text))} />
      ) : null}
    </div>
  )
}

/** Sentences that ask for nothing, so that nobody has to guess what became of them. */
function LeftOut({
  out,
  onBringIn
}: {
  out: readonly string[]
  onBringIn: (text: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const label = t('unfold.talk.bringIn', 'Make it a piece')
  return (
    <div data-piece="left-out" className="flex flex-col text-xs text-muted-foreground">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex cursor-pointer items-center gap-1 self-start rounded-sm px-1 py-1 outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
      >
        <ChevronRight
          className={cn(
            'size-3 transition-transform motion-reduce:transition-none',
            open && 'rotate-90'
          )}
        />
        {t('unfold.talk.leftOut', '{{count}} sentences left out', {
          count: out.length,
          defaultValue_one: '{{count}} sentence left out'
        })}
      </button>
      <Collapse open={open}>
        <ul className="flex flex-col">
          {out.map((text) => (
            <li key={text} className="flex items-center gap-1 py-0.5 pl-5">
              <span className="min-w-0 flex-1 wrap-anywhere">{text}</span>
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={label}
                title={label}
                onClick={() => onBringIn(text)}
              >
                <Plus />
              </Button>
            </li>
          ))}
        </ul>
      </Collapse>
    </div>
  )
}
