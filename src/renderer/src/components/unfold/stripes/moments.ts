import type { NativeChatMessage } from '#shared/native-chat/native-chat-types'
import type { NativeChatRailItem } from '@/components/native-chat/viewport/rail/native-chat-message-rail-items'
import type { Fold } from './stripes-types'

/** More stripes than this can't be told apart; the oldest are left out. */
const MOST_STRIPES = 40

/** The chat as it stood once one of the user's messages was answered. */
export type Moment = {
  item: NativeChatRailItem
  /** What folds away to stand here; null for now. */
  fold: Fold | null
  failed: boolean
}

export function momentsOf(
  items: readonly NativeChatRailItem[],
  reaches: (messageId: string) => boolean,
  failedTurns: ReadonlySet<string>
): readonly Moment[] {
  const loaded = items.filter(({ slotIndex }) => slotIndex !== null)
  return loaded
    .flatMap((item, index): Moment[] => {
      const next = loaded[index + 1]
      return next && !reaches(next.id)
        ? []
        : [
            {
              item,
              fold: next
                ? { firstId: next.id, at: next.timestamp, steps: loaded.length - 1 - index }
                : null,
              failed: failedTurns.has(item.id)
            }
          ]
    })
    .slice(-MOST_STRIPES)
}

/** The turns whose last command or tool failed, so what went wrong was never put right in that turn. */
export function turnsThatFailed({
  messages,
  turnKeys
}: {
  messages: readonly NativeChatMessage[]
  turnKeys: readonly (string | undefined)[]
}): ReadonlySet<string> {
  const failed = new Set<string>()
  messages.forEach((message, index) => {
    const turn = turnKeys[index]
    const result = message.blocks.findLast((block) => block.type === 'tool-result')
    if (turn === undefined || !result) {
      return
    }
    if (result.isError) {
      failed.add(turn)
    } else {
      failed.delete(turn)
    }
  })
  return failed
}
