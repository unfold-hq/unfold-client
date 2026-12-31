import { useRef, useState } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/class-names'

/** Text that you change where it stands. Enter or leaving it keeps the change, Escape does not. */
export function EditableText({
  text,
  label,
  placeholder,
  className,
  startsOpen = false,
  clearable = false,
  onKeep,
  onLeave
}: {
  text: string
  label: string
  placeholder?: string
  className?: string
  startsOpen?: boolean
  /** Leaving it empty is a change too. */
  clearable?: boolean
  onKeep: (text: string) => void
  /** After either, for a line that only stands there while it is written. */
  onLeave?: () => void
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(startsOpen ? text : null)
  const settled = useRef(false)
  const leave = (keep: boolean): void => {
    if (settled.current) {
      return
    }
    settled.current = true
    if (keep && draft !== null && (clearable || draft.trim()) && draft.trim() !== text) {
      onKeep(draft.trim())
    }
    setDraft(null)
    onLeave?.()
  }
  if (draft === null) {
    return (
      <button
        type="button"
        aria-label={text ? undefined : label}
        title={label}
        onClick={() => {
          settled.current = false
          setDraft(text)
        }}
        className={cn(
          'min-w-0 cursor-text rounded-sm text-left wrap-anywhere whitespace-pre-wrap outline-none focus-visible:ring-1 focus-visible:ring-ring',
          !text && 'text-muted-foreground',
          className
        )}
      >
        {text || placeholder}
      </button>
    )
  }
  return (
    <Textarea
      autoFocus
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.currentTarget.setSelectionRange(draft.length, draft.length)}
      onBlur={() => leave(true)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) {
          return
        }
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault()
          leave(true)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          leave(false)
        }
      }}
      className="field-sizing-content min-h-0 resize-none"
    />
  )
}
