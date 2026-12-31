import { useLayoutEffect, type RefObject } from 'react'
import { dictationSeparators } from '#shared/speech/dictation/dictation-transcript-spacing'
import { registerDictationComposerTarget } from '@/store/slices/dictation/dictation-composer-registry'
import { withWords } from './pieces'
import { changeTalk, readTalk } from './talks'

/** What is said from inside `place` lands in the words, also when the person takes hold of a piece meanwhile or puts the pane away. */
export function useSpokenWords(
  place: RefObject<HTMLElement | null>,
  field: RefObject<HTMLTextAreaElement | null>,
  projectId: string
): void {
  useLayoutEffect(() => {
    const element = place.current
    if (!element) {
      return
    }
    return registerDictationComposerTarget(element, (text) => {
      const { words } = readTalk(projectId)
      const area = field.current
      const here = area && document.activeElement === area ? area : null
      const before = words.slice(0, here?.selectionStart ?? words.length)
      const after = words.slice(here?.selectionEnd ?? words.length)
      const { leading, trailing } = dictationSeparators(before, text, after)
      changeTalk(projectId, (talk) =>
        withWords(talk, `${before}${leading}${text}${trailing}${after}`)
      )
      return true
    })
  }, [place, field, projectId])
}
