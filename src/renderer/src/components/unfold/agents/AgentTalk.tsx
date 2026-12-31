import { useLayoutEffect, useRef } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DelayedLoadingStatus } from '@/components/ui/DelayedLoadingStatus'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { WorkLook } from '#shared/unfold/unfold-contract'
import { linesWithWords, useAgentWords } from './agent-words'
import { AgentNow } from './AgentHeading'
import { AgentQuestion } from './AgentQuestion'
import { LookLines } from './LookLines'
import { LookScene } from './LookScene'
import { SteerField } from './SteerField'

const AT_THE_END_PX = 24

/** The talk of an agent that works for the person: what it did and said, what it does now, and a field to steer it. */
export function AgentTalk({
  look,
  problem,
  middle,
  takesKeyboard
}: {
  look: WorkLook | undefined
  problem: string
  middle: boolean
  takesKeyboard: number
}): React.JSX.Element {
  const t = useTranslate()
  if (!look) {
    return problem ? (
      <p role="status" className="p-4 text-xs wrap-anywhere text-muted-foreground">
        {problem}
      </p>
    ) : (
      <DelayedLoadingStatus
        label={t('unfold.agents.reading', 'Reading what the agent does')}
        className="m-4"
      />
    )
  }
  return (
    <>
      <Told look={look} middle={middle} />
      <div
        className={cn(
          'mx-auto flex w-full max-w-(--chat-content-max-width) shrink-0 flex-col gap-2',
          middle ? 'px-4 pb-3' : 'px-3 pb-2.5'
        )}
      >
        <div
          className={cn(
            'min-w-0 text-chat-foreground-faint',
            middle ? 'px-1.5 text-[13px]' : 'text-2xs'
          )}
        >
          <AgentNow look={look} />
        </div>
        {middle ? <SteerField look={look} takesKeyboard={takesKeyboard} /> : null}
      </div>
    </>
  )
}

function Told({ look, middle }: { look: WorkLook; middle: boolean }): React.JSX.Element {
  const lines = linesWithWords(look, useAgentWords(look.id))
  const box = useRef<HTMLDivElement>(null)
  const atTheEnd = useRef(true)
  useLayoutEffect(() => {
    if (box.current && atTheEnd.current) {
      box.current.scrollTop = box.current.scrollHeight
    }
  })
  return (
    <div
      ref={box}
      onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
        atTheEnd.current = scrollHeight - scrollTop - clientHeight < AT_THE_END_PX
      }}
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        middle ? 'overflow-y-auto scrollbar-sleek' : 'overflow-hidden mask-t-from-85%'
      )}
    >
      <div
        className={cn(
          'mx-auto mt-auto flex w-full max-w-(--chat-content-max-width) flex-col',
          middle ? 'gap-4 px-5 pt-6 pb-4' : 'gap-3 px-3 pt-3 pb-2'
        )}
      >
        <LookLines lines={lines} compact={!middle} />
        {look.question ? (
          middle ? (
            <AgentQuestion look={look} question={look.question} />
          ) : (
            <p className="text-xs font-medium wrap-anywhere text-foreground">
              {look.question.text}
            </p>
          )
        ) : look.scene && look.working ? (
          <LookScene scene={look.scene} className={middle ? 'max-h-72' : 'max-h-32'} />
        ) : null}
        {middle ? <Outcome look={look} /> : null}
      </div>
    </div>
  )
}

/** What there is to look at so far: the files that changed, and the pull request once it is there. */
function Outcome({ look }: { look: WorkLook }): React.JSX.Element | null {
  const t = useTranslate()
  const { changed, pullRequest, checks } = look
  if (!changed && !pullRequest) {
    return null
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {changed ? (
        <span className="tabular-nums" title={changed.files.join('\n')}>
          {t('unfold.agents.files', '{{count}} files changed', {
            count: changed.files.length,
            defaultValue_one: '{{count}} file changed'
          })}{' '}
          <span className="text-chat-diff-added">+{changed.added}</span>{' '}
          <span className="text-chat-diff-removed">−{changed.removed}</span>
        </span>
      ) : null}
      {checks ? <span>{checks.label}</span> : null}
      {pullRequest ? (
        <Button
          variant="link"
          size="inlineText"
          onClick={() => void openAppHttpLink(pullRequest.url)}
        >
          {pullRequest.label}
          <ExternalLink />
        </Button>
      ) : null}
    </div>
  )
}
