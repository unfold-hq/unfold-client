import type { CSSProperties, RefObject } from 'react'
import { Mic, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { keepFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useDictationMeter } from '../../dictation/dictation-meter-store'
import { useNativeChatDictation } from '../../native-chat/composer/editor/use-native-chat-dictation'

function openVoiceSettings(): void {
  useAppStore.getState().openSettingsTarget({ pane: 'voice', repoId: null })
  useAppStore.getState().openSettingsPage()
}

/** The app's own dictation, which puts what it hears where the caret is. */
export function TalkMic({
  field
}: {
  field: RefObject<{ focus: () => void } | null>
}): React.JSX.Element {
  const t = useTranslate()
  const voice = useAppStoreKey('settings', (settings) => settings?.voice?.enabled === true)
  const dictation = useNativeChatDictation(field, false)
  const { isDictating, isDictationHoldMode: holds } = dictation
  const label = isDictating
    ? t('unfold.talk.stop', 'Stop listening')
    : t('unfold.talk.start', 'Talk')
  const press = holds
    ? {
        onPointerDown: (event: React.PointerEvent) => {
          event.preventDefault()
          dictation.startHoldDictation()
        },
        onPointerUp: dictation.stopHoldDictation,
        onPointerCancel: dictation.stopHoldDictation
      }
    : { onClick: dictation.toggleDictation }
  return (
    <div className="flex min-w-0 items-center">
      <MicButton
        on={isDictating}
        off={!voice && !isDictating}
        label={label}
        press={voice || isDictating ? press : { onClick: openVoiceSettings }}
      />
      {/* The app's own listening bar takes this place while it hears. */}
      <div data-talk-listening="" className="flex h-16 min-w-0 flex-1 items-center pl-4">
        {isDictating ? null : (
          <p className="min-w-0 text-xs text-muted-foreground">
            {voice ? (
              holds ? (
                t('unfold.talk.hold', 'Hold it and talk')
              ) : (
                t('unfold.talk.press', 'Press and talk')
              )
            ) : (
              <>
                {t('unfold.talk.voiceOff', 'Typing works. To talk, switch on Voice.')}{' '}
                <Button variant="link-quiet" size="xs" onClick={openVoiceSettings}>
                  {t('unfold.talk.voiceSettings', 'Open the settings')}
                </Button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

function MicButton({
  on,
  off,
  label,
  press
}: {
  on: boolean
  off: boolean
  label: string
  press: React.ComponentProps<'button'>
}): React.JSX.Element {
  const { level } = useDictationMeter()
  const look: CSSProperties & Record<'--level', number> = { '--level': on ? level : 0 }
  return (
    <button
      type="button"
      data-talk-mic={on ? 'on' : off ? 'off' : ''}
      aria-label={label}
      aria-pressed={on}
      title={label}
      style={look}
      {...keepFocusPressProps}
      {...press}
    >
      {on ? <Square className="size-4 fill-current" /> : <Mic className="size-5" />}
    </button>
  )
}
