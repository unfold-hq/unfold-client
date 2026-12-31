import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Circle, MessageSquare, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { targetBotLinkItem } from '@/lib/agent-session/open/bot-link-item-target'
import type { SheetLine, SheetPart } from '#shared/unfold/ticket-sheet'
import { EditableText } from './EditableText'
import { lightUp } from './light-up'

/** One part of the ticket: its lines, where each came from in the chat, and room for one more. */
export function SheetPartLines({
  part,
  heading,
  lines,
  writtenAt,
  sessionId,
  onKeep,
  onTakeOut
}: {
  part: SheetPart
  heading: string
  lines: readonly SheetLine[]
  /** When the agent last wrote, so that only what is new lights up. */
  writtenAt: number
  sessionId: string
  onKeep: (id: string | null, text: string) => void
  onTakeOut: (id: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [adding, setAdding] = useState(false)
  if (lines.length === 0 && !adding) {
    return null
  }
  return (
    <section className="group/part flex flex-col gap-0.5">
      <div className="flex h-5 items-center justify-between">
        <h4 className="text-2xs font-medium text-muted-foreground">{heading}</h4>
        <span className="can-hover:opacity-0 can-hover:group-focus-within/part:opacity-100 can-hover:group-hover/part:opacity-100">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.sheet.addTo', 'Add to {{part}}', { part: heading })}
            title={t('unfold.sheet.add', 'Add a line')}
            onClick={() => setAdding(true)}
          >
            <Plus />
          </Button>
        </span>
      </div>
      <ul className="flex flex-col gap-0.5">
        {lines.map((line) => (
          <SheetLineRow
            key={line.id}
            line={line}
            writtenAt={writtenAt}
            open={part === 'done'}
            sessionId={sessionId}
            onKeep={(text) => onKeep(line.id, text)}
            onTakeOut={() => onTakeOut(line.id)}
          />
        ))}
        {adding ? (
          <li>
            <EditableText
              startsOpen
              text=""
              label={t('unfold.sheet.addTo', 'Add to {{part}}', { part: heading })}
              onKeep={(text) => onKeep(null, text)}
              onLeave={() => setAdding(false)}
            />
          </li>
        ) : null}
      </ul>
    </section>
  )
}

const ARRIVED_MS = 900
const JUST_NOW_MS = 1_500

function SheetLineRow({
  line,
  writtenAt,
  open,
  sessionId,
  onKeep,
  onTakeOut
}: {
  line: SheetLine
  writtenAt: number
  /** Something to check off once the work is done. */
  open: boolean
  sessionId: string
  onKeep: (text: string) => void
  onTakeOut: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const row = useRef<HTMLLIElement>(null)
  const dim = useRef<() => void>(undefined)
  const { from } = line
  const far = (): void => {
    dim.current?.()
    dim.current = undefined
  }
  const arrives = useEffectEvent(() => {
    if (row.current && Date.now() - writtenAt < JUST_NOW_MS) {
      lightUp(row.current, ARRIVED_MS)
    }
  })
  useEffect(() => {
    arrives()
    return () => dim.current?.()
  }, [])
  return (
    <li
      ref={row}
      onMouseEnter={() => {
        const source =
          from && document.querySelector(`[data-native-chat-message-id="${CSS.escape(from)}"]`)
        dim.current = source ? lightUp(source) : undefined
      }}
      onMouseLeave={far}
      className="group/line relative -mx-1.5 flex items-start gap-1.5 rounded-md px-1.5 py-0.5 text-xs leading-4.5 hover:bg-accent focus-within:bg-accent has-[textarea]:bg-transparent"
    >
      {open ? (
        <Circle aria-hidden className="mt-[3px] size-3 shrink-0 text-muted-foreground" />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <EditableText
          text={line.text}
          label={t('unfold.sheet.change', 'Change this line')}
          onKeep={onKeep}
        />
      </span>
      <span className="absolute right-0 bottom-0 flex rounded-md bg-accent group-has-[textarea]/line:hidden can-hover:opacity-0 can-hover:group-focus-within/line:opacity-100 can-hover:group-hover/line:opacity-100">
        {from ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('unfold.sheet.toMessage', 'Show it in the chat')}
            title={t('unfold.sheet.toMessage', 'Show it in the chat')}
            onClick={() => targetBotLinkItem(sessionId, from)}
          >
            <MessageSquare />
          </Button>
        ) : null}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('unfold.sheet.takeOut', 'Take it out')}
          title={t('unfold.sheet.takeOut', 'Take it out')}
          onClick={onTakeOut}
        >
          <X />
        </Button>
      </span>
    </li>
  )
}
