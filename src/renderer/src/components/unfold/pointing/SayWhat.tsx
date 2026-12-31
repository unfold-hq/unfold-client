import { useEffect, useRef, useState } from 'react'
import type { BrowserGrabPayload } from '#shared/browser/element-grab/browser-grab-types'
import type { PageSpot } from '#shared/unfold/pointing'
import { useTranslate } from '@/i18n/use-translate'
import { focusAtEnd } from '@/lib/text-input/focus/editable-target'
import { WordsField } from '../agents/WordsField'
import { PAST_LABEL_PX, useAtElement, type PageOnScreen } from './at-element'
import { changeElement, spotOf } from './change-it'
import { HelperChoice } from './HelperChoice'
import { useHelpers } from './helper-choice'

/** The field at what was pressed. Enter has it changed, Escape leaves it. */
export function SayWhat({
  browserPageId,
  worktreeId,
  payload,
  page,
  onNext
}: {
  browserPageId: string
  worktreeId: string
  payload: BrowserGrabPayload
  page: PageOnScreen
  /** The page waits for the next press. */
  onNext: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const card = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const [words, setWords] = useState('')
  const [spot, setSpot] = useState<PageSpot | null>(null)
  const { helpers, helper } = useHelpers(worktreeId)
  useEffect(() => {
    let current = true
    void spotOf(browserPageId, payload).then((found) => current && setSpot(found))
    return () => {
      current = false
    }
  }, [browserPageId, payload])
  useEffect(() => field.current?.focus(), [])
  useAtElement(
    card,
    page,
    spot,
    { ...payload.target.rectViewport, viewportWidth: payload.page.viewportWidth },
    PAST_LABEL_PX
  )
  const send = (): void => {
    const asked = words.trim()
    if (!asked) {
      return
    }
    changeElement({ worktreeId, words: asked, payload, spot, paneKey: helper?.paneKey ?? '' })
    onNext()
  }
  return (
    <div
      ref={card}
      role="group"
      aria-label={t('unfold.pointing.ask', 'What should change?')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing && !event.defaultPrevented) {
          event.preventDefault()
          event.stopPropagation()
          onNext()
        }
      }}
      className="@container pointer-events-auto absolute z-40 flex w-[min(27rem,calc(100%-1.5rem))] flex-col gap-1 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-floating motion-safe:animate-in motion-safe:duration-150 motion-safe:fade-in-0 motion-safe:zoom-in-95"
    >
      <WordsField
        fieldRef={field}
        label={t('unfold.pointing.ask', 'What should change?')}
        placeholder={t('unfold.pointing.ask', 'What should change?')}
        value={words}
        onChange={setWords}
        onSend={send}
        busy={false}
        sendLabel={t('unfold.pointing.change', 'Change it')}
      />
      <div className="flex min-w-0 items-center justify-between gap-2">
        <HelperChoice
          worktreeId={worktreeId}
          helpers={helpers}
          helper={helper}
          onChosen={() => focusAtEnd(field.current)}
        />
        <span className="shrink-0 pr-1.5 text-2xs text-muted-foreground">
          {t('unfold.pointing.escLeaves', 'Esc leaves it')}
        </span>
      </div>
    </div>
  )
}
