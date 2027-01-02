import { useRef, type ReactNode, type RefObject } from 'react'
import { ArrowUp } from 'lucide-react'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { focusAtEnd } from '@/lib/text-input/focus/editable-target'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { ImeTextarea } from '@/lib/text-input/ime/ime-text-field'
import { useBotItemOtherDictation } from '../../bots/items/questions/use-bot-item-other-dictation'
import { NativeChatComposerPrimaryButton } from '../../native-chat/composer/controls/NativeChatComposerPrimaryButton'
import { NativeChatDictationButton } from '../../native-chat/composer/controls/NativeChatDictationButton'

/** A line to type or talk in, sent with Enter. It grows with the words. */
export function WordsField({
  label,
  placeholder,
  value,
  onChange,
  onSend,
  busy,
  sendLabel,
  fieldRef,
  leading,
  below
}: {
  label: string
  placeholder: string
  value: string
  onChange: (words: string) => void
  onSend: () => void
  busy: boolean
  sendLabel: string
  fieldRef: RefObject<HTMLTextAreaElement | null>
  leading?: ReactNode
  below?: ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const rowRef = useRef<HTMLDivElement>(null)
  const { dictation, showButton, recordSelection } = useBotItemOtherDictation({
    rowRef,
    fieldRef,
    value,
    onChange,
    active: true
  })
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        ref={rowRef}
        className="flex min-w-0 cursor-text items-end gap-1 rounded-xl border border-chat-composer-border bg-chat-composer-surface p-1.5 shadow-xs native-chat-composer-card"
        onPointerDown={(event) => {
          if (
            event.target !== fieldRef.current &&
            !(event.target instanceof Element && event.target.closest('button'))
          ) {
            event.preventDefault()
            focusAtEnd(fieldRef.current)
          }
        }}
      >
        {leading}
        <ImeTextarea
          ref={fieldRef}
          rows={1}
          dir="auto"
          value={value}
          aria-label={label}
          placeholder={placeholder}
          className="scrollbar-sleek max-h-[8lh] min-h-[1lh] min-w-0 flex-1 resize-none self-center overflow-y-auto bg-transparent px-1.5 text-sm text-chat-foreground-strong outline-none [field-sizing:content] placeholder:text-chat-foreground-faint"
          onSelect={(event) => recordSelection(event.currentTarget)}
          onChange={(event) => {
            recordSelection(event.currentTarget)
            onChange(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || isImeOwnedKeyboardEvent(event)) {
              return
            }
            event.preventDefault()
            if (!event.repeat) {
              onSend()
            }
          }}
        />
        {showButton ? (
          <NativeChatDictationButton
            compact
            disabled={dictation.dictationDisabled}
            isDictating={dictation.isDictating}
            isHoldMode={dictation.isDictationHoldMode}
            onToggle={dictation.toggleDictation}
            onHoldStart={dictation.startHoldDictation}
            onHoldEnd={dictation.stopHoldDictation}
          />
        ) : null}
        <NativeChatComposerPrimaryButton
          size="compact"
          aria-label={sendLabel}
          title={t('unfold.agents.sendWithEnter', '{{action}} (Enter)', { action: sendLabel })}
          disabled={busy || !value.trim()}
          onClick={onSend}
        >
          {busy ? <LoadingSpinner className="size-3" /> : <ArrowUp />}
        </NativeChatComposerPrimaryButton>
      </div>
      {below ? <div className="px-1.5 text-2xs text-muted-foreground">{below}</div> : null}
    </div>
  )
}
