import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { dictationSeparators } from '#shared/speech/dictation/dictation-transcript-spacing'
import type { Talk } from '#shared/unfold/talk'
import { partsOf } from './sentences'

export type SentenceState = 'waits' | 'reading' | 'cut' | 'out'

/** The words as they are said or typed. What has its place turns grey, and lights up with its piece. */
export function TalkWords({
  field,
  talk,
  reading,
  lit,
  hears,
  onWords
}: {
  field: RefObject<HTMLTextAreaElement | null>
  talk: Talk
  reading: ReadonlySet<string>
  /** The sentences of the piece that is pointed at. */
  lit: ReadonlySet<string>
  /** What the microphone hears lands here. */
  hears: boolean
  onWords: (words: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const scroller = useRef<HTMLDivElement>(null)
  const { words, pieces, out } = talk
  const typed = useRef(words)
  const stateOf = useMemo(() => {
    const cut = new Set(pieces.flatMap(({ said }) => said))
    const left = new Set(out)
    return (text: string): SentenceState =>
      reading.has(text) ? 'reading' : cut.has(text) ? 'cut' : left.has(text) ? 'out' : 'waits'
  }, [pieces, out, reading])
  const parts = useMemo(() => partsOf(words), [words])
  useLayoutEffect(() => {
    // Words that left for the tracker are cut from under the caret, which stays where it was from the end.
    const area = field.current
    if (area && typed.current !== words) {
      const fromEnd = typed.current.length - area.selectionEnd
      const caret = Math.max(0, words.length - Math.max(0, fromEnd))
      if (document.activeElement === area) {
        area.setSelectionRange(caret, caret)
      }
      typed.current = words
    }
  }, [field, words])
  return (
    <div
      ref={scroller}
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col overflow-y-auto"
      onPointerDown={(event) => {
        if (event.target === scroller.current) {
          event.preventDefault()
          field.current?.focus()
        }
      }}
    >
      <div data-talk-words="" className="relative grid flex-1">
        <div aria-hidden="true" data-talk-mirror="">
          {parts.map(({ text, start, gap }) => (
            <span key={start}>
              {gap}
              <span
                data-said={text}
                data-state={stateOf(text)}
                data-lit={lit.has(text) ? '' : undefined}
              >
                {text}
              </span>
            </span>
          ))}
          {words.slice(parts.at(-1)?.end ?? 0)}
          {hears ? <Hearing words={words} scroller={scroller} /> : null}
          {'\u200b'}
        </div>
        <textarea
          ref={field}
          autoFocus
          value={words}
          aria-label={t('unfold.talk.words', 'What you want done')}
          placeholder={
            hears ? '' : t('unfold.talk.placeholder', 'Say everything you want done, in any order.')
          }
          onChange={({ target }) => {
            typed.current = target.value
            onWords(target.value)
          }}
        />
      </div>
    </div>
  )
}

/** What the microphone heard and did not settle on yet. */
function Hearing({
  words,
  scroller
}: {
  words: string
  scroller: RefObject<HTMLDivElement | null>
}): React.JSX.Element {
  const { tentative, speechPending } = useAppStoreKey('liveText')
  const heard = tentative.trim()
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [scroller, words, heard])
  return (
    <span data-state="hearing">
      {dictationSeparators(words, heard, '').leading}
      {heard}
      {speechPending && !heard ? ' …' : null}
    </span>
  )
}
