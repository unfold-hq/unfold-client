import { useEffect, useState } from 'react'
import { ChevronsDownUp } from 'lucide-react'
import type { AgentSessionRewindCheckpointAvailability } from '#shared/agent-session/lifecycle/rewind/agent-session-rewind'
import type { NativeChatTurnDiff } from '#shared/native-chat/tools/native-chat-turn-diffs'
import { sayNativeChatRewindCheckpointUnavailable } from '@/components/native-chat/messages/actions/native-chat-rewind-copy'
import type { NativeChatRailItem } from '@/components/native-chat/viewport/rail/native-chat-message-rail-items'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Fold, Stripes } from './stripes-types'
import { foldedTurnDiffs } from './use-folded-transcript'

const NAMED_FILES = 3
const SETTLED_MS = 160

const nameOf = (path: string): string => path.split(/[\\/]/).at(-1) || path

/** Asks once the stripe rests, so dragging past a moment asks nothing about it. */
function useFilesAt(
  stripes: Stripes,
  { firstId }: Fold
): AgentSessionRewindCheckpointAvailability | undefined {
  const [found, setFound] = useState<{
    firstId: string
    files: AgentSessionRewindCheckpointAvailability
  }>()
  const { checkFiles } = stripes
  useEffect(() => {
    if (!checkFiles) {
      return
    }
    let current = true
    const rest = setTimeout(() => {
      void checkFiles(firstId).then(
        (files) => current && setFound({ firstId, files }),
        () => undefined
      )
    }, SETTLED_MS)
    return () => {
      current = false
      clearTimeout(rest)
    }
  }, [checkFiles, firstId])
  return found?.firstId === firstId ? found.files : undefined
}

/** Closes a folded transcript: how much is away, what goes back with it, and the two ways on. */
export function FoldBar({
  stripes,
  fold,
  ...folded
}: {
  stripes: Stripes | null
  fold: Fold | null
  foldTo: (fold: Fold | null) => void
  items: readonly NativeChatRailItem[]
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>
}): React.JSX.Element | null {
  return stripes && fold ? <FoldedAway stripes={stripes} fold={fold} {...folded} /> : null
}

function FoldedAway({
  stripes,
  fold,
  foldTo,
  items,
  turnDiffs
}: {
  stripes: Stripes
  fold: Fold
  foldTo: (fold: Fold | null) => void
  items: readonly NativeChatRailItem[]
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>
}): React.JSX.Element {
  const t = useTranslate()
  const files = useFilesAt(stripes, fold)
  const { goingBack } = stripes
  const names = [
    ...new Set(
      foldedTurnDiffs(items, fold, turnDiffs).flatMap((turn) =>
        turn.files.map(({ path }) => nameOf(path))
      )
    )
  ]
  const named = names.slice(0, NAMED_FILES).join(', ')
  const more = names.length - NAMED_FILES
  const filesLine =
    files === undefined
      ? ''
      : !files.canRestoreFiles
        ? `${t('unfold.stripes.filesStayHere', 'The files stay as they are.')} ${sayNativeChatRewindCheckpointUnavailable(files.reason)}`
        : names.length === 0
          ? t('unfold.stripes.filesToo', 'The files go back too.')
          : more > 0
            ? t(
                'unfold.stripes.filesTooMore',
                'The files go back too: {{named}} and {{more}} more.',
                { named, more }
              )
            : t('unfold.stripes.filesTooNamed', 'The files go back too: {{named}}.', { named })
  return (
    <div
      data-unfold-fold-bar
      className="flex flex-col gap-1 border-t border-dashed border-border pt-3"
    >
      <div className="-ml-1.5 flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          disabled={goingBack}
          onClick={() => foldTo(null)}
        >
          <ChevronsDownUp />
          {fold.steps === 1
            ? t('unfold.stripes.foldedOne', '1 step folded away')
            : t('unfold.stripes.foldedMany', '{{steps}} steps folded away', { steps: fold.steps })}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={goingBack || stripes.heldBack !== null}
          onClick={stripes.goBackNow}
        >
          {goingBack
            ? t('unfold.stripes.goingBack', 'Going back…')
            : t('unfold.stripes.goBack', 'Go back to here')}
        </Button>
      </div>
      <p role="status" className="min-h-4 text-xs text-muted-foreground">
        {t('unfold.stripes.sendToGoOn', 'Send a message to go on from here.')} {filesLine}
      </p>
    </div>
  )
}
