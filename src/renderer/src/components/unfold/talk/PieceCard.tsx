import { useLayoutEffect, useRef } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS as DragCss } from '@dnd-kit/utilities'
import {
  ArrowUpToLine,
  CircleDot,
  GripVertical,
  Link2,
  Plus,
  Split,
  Unlink2,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { TalkPiece } from '#shared/unfold/talk'
import { EditableText } from '../ticket-sheet/EditableText'
import { fallOut } from './fall-out'
import { ticketOf } from './pieces'
import type { Sending } from './send-talk'
import { goesTo, type Standing } from './way'

export type PieceActions = {
  change: (change: Partial<TalkPiece>) => void
  /** Missing for the first one. */
  joinAbove?: () => void
  takeApart?: () => void
  leaveOut: () => void
}

/** One piece of work, with the words it came from a hover away. */
export function PieceCard({
  piece,
  standing,
  lit,
  born,
  sending,
  onLit,
  actions
}: {
  piece: TalkPiece
  standing: Standing
  lit: boolean
  /** Cut just now, so it comes out of its words. */
  born: boolean
  sending: Sending | undefined
  onLit: (lit: boolean) => void
  actions: PieceActions
}): React.JSX.Element {
  const t = useTranslate()
  const { id, title, said, done, made } = piece
  const card = useRef<HTMLLIElement>(null)
  const drag = useDraggable({ id, disabled: made !== undefined || sending?.state === 'sending' })
  const drop = useDroppable({ id })
  const busy = sending?.state === 'sending'
  const fell = useRef(false)
  useLayoutEffect(() => {
    if (born && !fell.current && card.current) {
      card.current.scrollIntoView({ block: 'nearest' })
      const words = card.current
        .closest('[data-stage-pane]')
        ?.querySelector(`[data-said="${CSS.escape(said[0] ?? '')}"]`)
      fallOut(words ?? null, card.current)
    }
    fell.current = true
  }, [born, said])
  return (
    <li
      ref={(node) => {
        card.current = node
        drag.setNodeRef(node)
        drop.setNodeRef(node)
      }}
      data-piece={id}
      style={{ transform: DragCss.Translate.toString(drag.transform) }}
      onPointerEnter={() => onLit(true)}
      onPointerLeave={() => onLit(false)}
      onFocus={() => onLit(true)}
      onBlur={() => onLit(false)}
      onPointerDown={(event) => {
        if (event.target instanceof Element && !event.target.closest('textarea')) {
          drag.listeners?.onPointerDown?.(event)
        }
      }}
      className={cn(
        'group/piece relative flex min-w-0 touch-none gap-2 rounded-lg border border-border bg-card px-2.5 py-2.5 transition-[background-color,box-shadow,border-color] duration-150 motion-reduce:transition-none',
        lit && !drag.isDragging && 'border-foreground/25',
        drag.isDragging ? 'z-10 cursor-grabbing bg-popover shadow-floating' : 'cursor-grab',
        drop.isOver && !drag.isDragging && 'border-foreground bg-accent ring-1 ring-foreground',
        busy && 'opacity-60'
      )}
    >
      <GripVertical
        aria-hidden="true"
        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/70"
      />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <EditableText
          text={title}
          label={t('unfold.talk.rename', 'Change the title')}
          className="text-sm leading-5 font-medium text-foreground"
          onKeep={(next) => actions.change({ title: next, ownTitle: true })}
        />
        <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {ticketOf(piece) ? (
            <CircleDot aria-hidden="true" className="size-3 shrink-0" />
          ) : (
            <Plus aria-hidden="true" className="size-3 shrink-0" />
          )}
          <span className="min-w-0 wrap-anywhere" title={ticketOf(piece)?.title}>
            {goesTo(piece, standing, t)}
          </span>
        </span>
        {done || !ticketOf(piece) ? (
          <EditableText
            text={done}
            label={t('unfold.talk.doneLabel', 'When it is done')}
            placeholder={t('unfold.talk.doneHint', 'When is it done?')}
            clearable
            className="text-xs leading-4.5"
            onKeep={(next) => actions.change({ done: next })}
          />
        ) : null}
        {sending?.state === 'failed' ? (
          <p role="status" className="text-xs wrap-anywhere text-status-warning-text">
            {made
              ? t('unfold.talk.halfway', 'Its ticket is there. {{why}}', { why: sending.message })
              : sending.message}
          </p>
        ) : null}
      </div>
      {busy ? (
        <LoadingSpinner className="mt-0.5 size-3.5 shrink-0" />
      ) : made ? null : (
        <PieceButtons piece={piece} actions={actions} t={t} />
      )}
    </li>
  )
}

function PieceButtons({
  piece: { ticket, apart },
  actions,
  t
}: {
  piece: TalkPiece
  actions: PieceActions
  t: Translate
}): React.JSX.Element {
  const buttons = [
    {
      act: ticket && (() => actions.change({ apart: apart ? undefined : true })),
      label: apart
        ? t('unfold.talk.putOn', 'Put it on {{ticket}}', {
            ticket: ticket?.identifier || ticket?.title
          })
        : t('unfold.talk.ownTicket', 'Make it a new ticket'),
      icon: apart ? <Link2 /> : <Unlink2 />
    },
    {
      act: actions.joinAbove,
      label: t('unfold.talk.joinAbove', 'Join with the one above'),
      icon: <ArrowUpToLine />
    },
    {
      act: actions.takeApart,
      label: t('unfold.talk.takeApart', 'Take it apart'),
      icon: <Split />
    },
    { act: actions.leaveOut, label: t('unfold.talk.leaveOut', 'Leave it out'), icon: <X /> }
  ]
  return (
    <span className="absolute top-1.5 right-1.5 flex rounded-md bg-card can-hover:opacity-0 can-hover:group-focus-within/piece:opacity-100 can-hover:group-hover/piece:opacity-100">
      {buttons.map(({ act, label, icon }) =>
        act ? (
          <Button
            key={label}
            variant="ghost-muted"
            size="icon-xs"
            aria-label={label}
            title={label}
            onClick={act}
          >
            {icon}
          </Button>
        ) : null
      )}
    </span>
  )
}
