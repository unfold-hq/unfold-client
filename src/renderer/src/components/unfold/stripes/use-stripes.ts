import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'
import type { NativeChatPaneForks } from '@/components/native-chat/messages/actions/use-native-chat-fork'
import type { useStructuredAgentSession } from '@/components/native-chat/session/structured/use-structured-agent-session'
import { errorMessage } from '#shared/errors/error-message'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import type { KeptSteps } from '#shared/unfold/project-view-settings'
import { useTranslate } from '@/i18n/use-translate'
import { useConfirmationDialog } from '@/lib/confirmation/confirmation-dialog-context'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { goBack, type WentBack } from './go-back'
import { keepSteps, openKeptSteps, rememberKept, type StripesPane } from './keep-steps'
import type { Fold, Stripes } from './stripes-types'
import { useUntil } from './use-until'

const NONE_KEPT: readonly KeptSteps[] = []

/** The stripes beside a chat, and the chat's sending: what is sent while steps are folded away goes on from there. */
export function useStripes(
  pane: StripesPane,
  controller: ReturnType<typeof useStructuredAgentSession>,
  forks: NativeChatPaneForks,
  transport: NativeChatStructuredComposerTransport
): { stripes: Stripes | null; transport: NativeChatStructuredComposerTransport } {
  const t = useTranslate()
  const { sessionId } = pane
  const wanted = useAppStoreKey('settings', showsProjectView)
  const kept = useAppStoreKey(
    'settings',
    (settings) => settings?.keptSteps?.[sessionId] ?? NONE_KEPT
  )
  const confirm = useConfirmationDialog()
  const until = useUntil()
  const { surface, blockedRef } = controller.rewind
  const [held, setHeld] = useState<{ sessionId: string; fold: Fold } | null>(null)
  const [leaving, setLeaving] = useState<string | null>(null)
  const goingBack = leaving === sessionId
  if (held && (held.sessionId !== sessionId || (controller.isWorking && !goingBack))) {
    setHeld(null)
  }
  const fold = held?.sessionId === sessionId ? held.fold : null
  const latest = useRef({ controller, transport })
  useLayoutEffect(() => {
    latest.current = { controller, transport }
  })

  const mayLose = (steps: number): Promise<boolean> =>
    confirm({
      title: t('unfold.stripes.loseTitle', 'Go on without what came after?'),
      description:
        steps === 1
          ? t(
              'unfold.stripes.loseOne',
              'This agent can’t keep a copy, so the step you folded away is gone for good.'
            )
          : t(
              'unfold.stripes.loseMany',
              'This agent can’t keep a copy, so the {{steps}} steps you folded away are gone for good.',
              { steps }
            ),
      confirmLabel: t('unfold.stripes.loseConfirm', 'Go on'),
      confirmVariant: 'destructive'
    })

  const goBackNow = useLatestHandler(async (): Promise<WentBack> => {
    if (!fold || !surface || goingBack) {
      return { ok: false, why: 'refused' }
    }
    setLeaving(sessionId)
    return goBack({
      fold,
      rewind: surface,
      keep: () => keepSteps(pane, controller, forks.fork, fold.steps),
      mayLose: () => mayLose(fold.steps),
      wentBack: async () => {
        await until(() => !blockedRef.current)
        return !latest.current.controller.journalItems.some(({ itemId }) => itemId === fold.firstId)
      }
    })
      .then((outcome) => {
        if (outcome.ok) {
          if (outcome.kept) {
            rememberKept(sessionId, outcome.kept, fold.at)
          }
          setHeld(null)
        }
        return outcome
      })
      .finally(() => setLeaving(null))
  })
  const openKept = useLatestHandler((steps: KeptSteps) => void openKeptSteps(pane, steps))

  const stripes = useMemo<Stripes | null>(
    () =>
      wanted && surface?.goBack
        ? {
            heldBack: surface.disabledReason,
            reaches: (messageId) => surface.eligibleItemIds?.has(messageId) ?? true,
            fold,
            foldTo: (next) => setHeld(next && { sessionId, fold: next }),
            goingBack,
            goBackNow: () =>
              void goBackNow().catch((error: unknown) => toast.error(errorMessage(error))),
            checkFiles: surface.checkCheckpoint,
            kept,
            openKept
          }
        : null,
    [wanted, surface, fold, goingBack, goBackNow, kept, openKept, sessionId]
  )
  const folded = stripes !== null && fold !== null
  return {
    stripes,
    transport: useMemo<NativeChatStructuredComposerTransport>(
      () =>
        folded
          ? {
              ...transport,
              promptSuggestion: null,
              send: async (...message) => {
                const outcome = await goBackNow()
                if (!outcome.ok) {
                  throw new Error(
                    outcome.why === 'called-off'
                      ? t('unfold.stripes.calledOff', 'You called it off, so nothing changed.')
                      : t(
                          'unfold.stripes.notBack',
                          'The chat could not go back, so your message was not sent.'
                        )
                  )
                }
                return (await latest.current.transport.send(...message)) !== false
              }
            }
          : transport,
      [folded, transport, goBackNow, t]
    )
  }
}
