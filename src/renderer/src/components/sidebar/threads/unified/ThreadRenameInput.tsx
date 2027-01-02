import { createContext, useCallback, useRef, useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'

export const ThreadRenameEditorContext = createContext<ReactNode>(null)

export function ThreadRenameInput({
  title,
  onSave,
  onClose
}: {
  title: string
  onSave: (title: string) => void
  onClose: (restoreFocus: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [value, setValue] = useState(title)
  const resolved = useRef(false)
  const focusFrame = useRef<number | null>(null)
  const setInput = useCallback((input: HTMLInputElement | null) => {
    if (focusFrame.current !== null) {
      cancelAnimationFrame(focusFrame.current)
      focusFrame.current = null
    }
    if (input) {
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = null
        input.focus()
        input.select()
      })
    }
  }, [])
  const finish = (save: boolean, restoreFocus = false): void => {
    if (resolved.current) {
      return
    }
    resolved.current = true
    const name = value.trim()
    if (save && name && name !== title.trim()) {
      onSave(name)
    }
    onClose(restoreFocus)
  }
  return (
    <Input
      ref={setInput}
      surface="inline"
      style={{ font: 'inherit' }}
      aria-label={t('threads.renameThread', 'Rename thread')}
      value={value}
      spellCheck={false}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true)}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (isImeCompositionKeyDown(event)) {
          return
        }
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault()
          finish(event.key === 'Enter', true)
        }
      }}
    />
  )
}
