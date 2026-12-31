import { Eye } from 'lucide-react'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { NativeChatUserBubble } from '@/components/native-chat/messages/rows/NativeChatUserBubble'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useTranslate } from '@/i18n/use-translate'
import type { ChangeReason, LookHere } from '#shared/unfold/unfold-contract'
import { CodeLines } from './CodeLines'
import { folderOf, nameOf, type WalkStop } from './walk-stops'

const CLOCK = { hour: 'numeric', minute: '2-digit' } as const

function clock(at: number): string {
  const today = new Date(at).toDateString() === new Date().toDateString()
  return uiDateTimeFormat(today ? CLOCK : { weekday: 'short', ...CLOCK }).format(at)
}

/** One place of the change from close by, with the words it came from. */
export function WalkHalt({
  stop,
  forward,
  picked,
  onPick
}: {
  stop: WalkStop
  /** The line the person talks about. */
  picked: string
  onPick: (key: string) => void
  /** Which way the walk went to get here. */
  forward: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { file, places, place, look } = stop
  return (
    <div className="mx-auto my-auto flex w-full max-w-4xl flex-col gap-4 px-6 py-5">
      {look || place.reason ? (
        <div key={stop.id} data-walk-words="" className="flex min-w-0 flex-col gap-3">
          {place.reason ? <Reason reason={place.reason} /> : null}
          {look ? <LookFirst look={look} /> : null}
        </div>
      ) : null}
      <div
        data-walk-key={file.path}
        className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-background"
      >
        <div className="flex min-w-0 items-baseline gap-2 px-4 pt-3 pb-2">
          <h2 className="min-w-0 shrink-0 truncate font-mono text-[13px] text-foreground">
            {nameOf(file.path)}
          </h2>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {folderOf(file.path)}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {file.state === 'added'
              ? t('unfold.walk.newFile', 'New file')
              : file.state === 'removed'
                ? t('unfold.walk.goneFile', 'Removed')
                : file.was
                  ? t('unfold.walk.movedFile', 'Was {{path}}', { path: file.was })
                  : t('unfold.walk.line', 'line {{line}}', { line: place.at })}
          </span>
        </div>
        <div key={stop.id} data-walk-from={forward ? 'right' : 'left'} className="min-w-0 pb-4">
          <CodeLines places={places} path={file.path} picked={picked} onPick={onPick} />
          {place.cut > 0 ? (
            <p className="px-4 pt-2 text-xs text-muted-foreground">
              {t('unfold.walk.cut', '{{count}} more lines', {
                count: place.cut,
                defaultValue_one: '{{count}} more line'
              })}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function LookFirst({ look }: { look: LookHere }): React.JSX.Element {
  return (
    <p className="flex min-w-0 items-start gap-2 text-sm">
      <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 wrap-anywhere">
        <span className="font-medium text-foreground">{look.title}</span>{' '}
        <span className="text-chat-foreground">{look.detail}</span>
      </span>
    </p>
  )
}

/** The sentence a change came from, and what a person had said right before it. */
function Reason({ reason: { said, told } }: { reason: ChangeReason }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      {told ? (
        <div className="flex min-w-0 flex-col items-end gap-1">
          <span className="text-2xs text-muted-foreground">
            {told.by
              ? t('unfold.walk.toldBy', '{{name}} said at {{time}}', {
                  name: told.by,
                  time: clock(told.at)
                })
              : t('unfold.walk.toldYou', 'You said at {{time}}', {
                  time: clock(told.at)
                })}
          </span>
          <NativeChatUserBubble className="wrap-anywhere whitespace-pre-line">
            {told.text}
          </NativeChatUserBubble>
        </div>
      ) : null}
      {said ? (
        <CommentMarkdownAsync
          content={said}
          className="max-w-(--chat-content-max-width) text-sm leading-relaxed text-chat-foreground"
        />
      ) : null}
    </div>
  )
}
