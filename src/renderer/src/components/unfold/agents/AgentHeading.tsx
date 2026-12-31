import { useTranslate } from '@/i18n/use-translate'
import { formatUiNarrowDurationFromSeconds } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import { useNativeChatElapsedSeconds } from '../../native-chat/conversation/turns/use-native-chat-elapsed-seconds'
import type { Tone, WorkLook } from '#shared/unfold/unfold-contract'

const DOT: Record<Tone, string> = {
  neutral: 'bg-muted-foreground',
  accent: 'bg-foreground',
  success: 'bg-status-success',
  warning: 'bg-status-warning',
  danger: 'bg-destructive'
}

export function AgentDot({ look }: { look: WorkLook | undefined }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        look?.question
          ? DOT.warning
          : look?.working
            ? 'bg-status-success motion-safe:animate-pulse'
            : DOT[look?.tone ?? 'neutral']
      )}
    />
  )
}

/** Where the agents stand, in a few words: how long they work on it, or what they wait for. */
export function AgentState({ look }: { look: WorkLook }): React.JSX.Element {
  const t = useTranslate()
  const seconds = useNativeChatElapsedSeconds(look.since || null, look.working)
  return (
    <span className="shrink-0 tabular-nums">
      {look.question
        ? t('unfold.agents.waitsForYou', 'Waits for you')
        : look.working
          ? t('unfold.agents.workingFor', 'Works {{time}}', {
              time: formatUiNarrowDurationFromSeconds(seconds)
            })
          : look.state}
    </span>
  )
}

/** What the agent does this moment, with the step of its own plan. */
export function AgentNow({ look }: { look: WorkLook }): React.JSX.Element | null {
  const t = useTranslate()
  const { plan, now, working, sentence, question } = look
  if (!working) {
    return sentence && !question ? (
      <p className="line-clamp-2 min-w-0 wrap-anywhere">{sentence}</p>
    ) : null
  }
  return (
    <p className="flex min-w-0 items-baseline gap-2">
      <span className="min-w-0 truncate shimmer shimmer-steps-30 motion-reduce:animate-none">
        {plan?.text || now || t('unfold.agents.starting', 'Gets started')}
      </span>
      {plan ? (
        <span className="shrink-0 tabular-nums">
          {t('unfold.agents.step', 'step {{number}} of {{of}}', {
            number: plan.number,
            of: plan.of
          })}
        </span>
      ) : null}
    </p>
  )
}
