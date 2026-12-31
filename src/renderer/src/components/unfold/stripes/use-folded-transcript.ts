import { useLayoutEffect, useMemo, useRef } from 'react'
import type { NativeChatTimedRow } from '@/components/native-chat/conversation/slots/native-chat-timed-rows'
import type { NativeChatTranscriptSlot } from '@/components/native-chat/conversation/slots/native-chat-transcript-slots'
import type { NativeChatRailItem } from '@/components/native-chat/viewport/rail/native-chat-message-rail-items'
import type { NativeChatTurnDiff } from '#shared/native-chat/tools/native-chat-turn-diffs'
import { keptStepsRow } from './KeptStepsRow'
import { glide, standingRows, type Standing } from './glide'
import type { Fold, Stripes } from './stripes-types'

const opensWith = (slot: NativeChatTranscriptSlot, messageId: string): boolean =>
  slot.kind === 'message' &&
  (slot.message.id === messageId || slot.updates?.some(({ id }) => id === messageId) === true)

/** The transcript up to where the steps fold away, without what happened beside it after that. */
export function useFoldedTranscript(
  stripes: Stripes | null,
  slots: readonly NativeChatTranscriptSlot[],
  rows: readonly NativeChatTimedRow[] | undefined
): {
  slots: readonly NativeChatTranscriptSlot[]
  timedRows: readonly NativeChatTimedRow[] | undefined
  fold: Fold | null
} {
  const fold = stripes?.fold ?? null
  return useMemo(() => {
    const cut = fold ? slots.findIndex((slot) => opensWith(slot, fold.firstId)) : -1
    if (!fold || cut === -1) {
      return { slots, timedRows: rows, fold: null }
    }
    const until = fold.at ?? Infinity
    return { slots: slots.slice(0, cut), timedRows: rows?.filter(({ at }) => at < until), fold }
  }, [slots, rows, fold])
}

/** What the agent changed in each step that is folded away. */
export function foldedTurnDiffs(
  items: readonly NativeChatRailItem[],
  { firstId }: Fold,
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>
): readonly NativeChatTurnDiff[] {
  const first = items.findIndex(({ id }) => id === firstId)
  return first === -1 ? [] : items.slice(first).flatMap(({ id }) => turnDiffs.get(id) ?? [])
}

/** The chat's stripes, but not in a subagent's view, and what was kept as rows beside the conversation. */
export function useStripesBeside(
  subagentId: string | null,
  chatStripes: Stripes | null | undefined,
  rows: readonly NativeChatTimedRow[] | undefined
): { stripes: Stripes | null; timedRows: readonly NativeChatTimedRow[] | undefined } {
  const stripes = subagentId === null && chatStripes ? chatStripes : null
  const kept = stripes?.kept
  const open = stripes?.openKept
  const timedRows = useMemo(
    () =>
      kept?.length && open
        ? [...(rows ?? []), ...kept.map((steps) => keptStepsRow(steps, open))]
        : rows,
    [rows, kept, open]
  )
  return { stripes, timedRows }
}

/** Folds with the rows gliding along, and keeps the end of what is left in view. */
export function useGlidingFold(
  stripes: Stripes | null,
  {
    scrollRef,
    columnRef,
    scrollToBottom
  }: {
    scrollRef: React.RefObject<HTMLElement | null>
    columnRef: React.RefObject<HTMLElement | null>
    scrollToBottom: () => void
  }
): (fold: Fold | null) => void {
  const before = useRef<Standing | null>(null)
  const firstId = stripes?.fold?.firstId
  const shown = useRef(firstId)
  useLayoutEffect(() => {
    if (shown.current === firstId) {
      return
    }
    shown.current = firstId
    scrollToBottom()
    if (before.current && scrollRef.current && columnRef.current) {
      glide(scrollRef.current, columnRef.current, before.current)
    }
    before.current = null
  }, [firstId, scrollToBottom, scrollRef, columnRef])
  return (fold) => {
    if (fold?.firstId === firstId) {
      return
    }
    before.current = scrollRef.current && standingRows(scrollRef.current)
    stripes?.foldTo(fold)
  }
}
