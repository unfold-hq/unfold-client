import { idleChat } from './consult-agent'
import type { ReactNode } from 'react'
import { ArrowUpRight, Check, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { useConsultation } from './use-consultation'
import type { ThreadLine } from './project-rows'
import { threadRowTitle } from '../../sidebar/threads/unified/thread-list-title'

type Props = {
  route: ReturnType<typeof useConsultation>
  question: string
  change: (value: string) => void
  chats: ThreadLine[]
  selected: string[]
  from: () => void
  visit: (line: ThreadLine) => void
  remove: (key: string) => void
  live: boolean
  switchLive: () => void
  locked: boolean
  children: ReactNode
}

export function ConsultChats({
  from,
  route,
  question,
  change,
  chats,
  selected,
  visit,
  remove,
  live,
  switchLive,
  locked,
  children
}: Props) {
  const t = useTranslate()
  const { direct, mode, stage, busy, finished, results } = route
  const reviewing = stage === 'review'
  const picking = mode === 'pick' && !reviewing
  const invalid = selected.length === 0 || selected.length > 6
  const valid =
    question.trim() &&
    question.length <= 2000 &&
    chats.length > 0 &&
    (!direct ||
      (chats.some(idleChat) &&
        selected.every((key) => chats.some((line) => line.key === key && idleChat(line))))) &&
    (!invalid || picking || mode === 'auto')
  const action = picking
    ? t('unfold.consult.find', 'Find related chats')
    : direct
      ? t('unfold.consult.dispatch', 'Ask live agents')
      : mode === 'auto'
        ? t('unfold.consult.ask', 'Ask using chat history')
        : t('unfold.consult.read', 'Read selected chats ({{count}})', { count: selected.length })
  const title =
    stage === 'planning'
      ? t('unfold.consult.planning', 'Finding related chats…')
      : stage === 'combining'
        ? t('unfold.consult.combining', 'Comparing replies…')
        : t('unfold.consult.reading', 'Reading chats… {{done}} of {{count}}', {
            done: results.filter((row) => row.answer || row.failed).length,
            count: results.length
          })
  return (
    <div className="min-h-0 overflow-y-auto scrollbar-sleek p-3 text-sm sm:p-5">
      <ConsultOptions route={route} live={live} locked={locked} switchLive={switchLive} />
      {live ? (
        children
      ) : (
        <>
          {!finished && !busy && <ConsultInfo route={route} chats={chats} selected={selected} />}
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid && !busy && !finished) {
                void route.start()
              }
            }}
          >
            {!busy && !finished ? (
              <textarea
                className="w-full resize-none rounded-lg border bg-muted/40 p-3"
                rows={3}
                value={question}
                onChange={(event) => {
                  if (reviewing || stage !== 'idle') {
                    route.reset(mode)
                  }
                  change(event.target.value)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                aria-label={t('unfold.lead.question', 'What do you need to know?')}
                placeholder={t('unfold.consult.example', 'What is blocking the release?')}
              />
            ) : (
              <p className="my-4 whitespace-pre-wrap break-words font-medium">{question}</p>
            )}
            {question.length > 2000 && (
              <p role="alert">
                {t('unfold.consult.long', 'Shorten the question to 2,000 characters.')}
              </p>
            )}
            {(reviewing || mode === 'manual') && !busy && !finished && (
              <ReviewPicks route={route} chats={chats} selected={selected} remove={remove} />
            )}
            {(stage === 'failed' || stage === 'empty') && (
              <p role="alert">
                {stage === 'failed'
                  ? t(
                      'unfold.consult.failed',
                      'Couldn’t match chats. Check the provider, switch provider or choose Manual.'
                    )
                  : t(
                      'unfold.consult.noMatch',
                      'No close match. Select chats yourself or rephrase the question.'
                    )}
              </p>
            )}
            {busy ? (
              <div className="flex flex-wrap items-center gap-2" role="status">
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
                {title}
                <Button type="button" variant="outline" size="sm" onClick={route.stop}>
                  {t('unfold.consult.stop', 'Stop after current calls')}
                </Button>
              </div>
            ) : finished ? (
              <>
                {results.some((row) => row.answer) && (
                  <Button type="button" size="sm" onClick={from}>
                    {t('unfold.from.continue', 'Continue in new chat')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    route.reset(mode)
                    route.setDirect(false)
                    change('')
                  }}
                >
                  {t('unfold.lead.next', 'New question')}
                </Button>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  disabled={
                    !valid || selected.some((key) => !chats.some((line) => line.key === key))
                  }
                >
                  {action}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {picking
                    ? t('unfold.consult.selection', 'Suggestions only · One AI call')
                    : direct
                      ? t('unfold.consult.bill', 'Live agents · Normal tools and costs')
                      : t('unfold.consult.rate', 'Read-only · AI charges may apply')}
                </span>
              </div>
            )}
          </form>
          <ConsultResults route={route} chats={chats} visit={visit} />
        </>
      )}
    </div>
  )
}

function ConsultOptions({
  route,
  live,
  locked,
  switchLive
}: Pick<Props, 'route' | 'live' | 'locked' | 'switchLive'>) {
  const t = useTranslate()
  const { mode, busy, finished, agent } = route
  const reviewing = route.stage === 'review'
  const modes = [
    ['auto', t('unfold.consult.auto', 'Auto')],
    ['pick', t('unfold.consult.pick', 'Pick related')],
    ['manual', t('unfold.consult.manual', 'Manual')]
  ] as const
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t('unfold.consult.mode', 'Chat selection')}
          className="flex flex-wrap gap-1"
        >
          {modes.map(([id, label]) => (
            <Button
              size="sm"
              key={id}
              disabled={busy || locked || finished}
              aria-pressed={mode === id}
              variant={mode === id ? 'secondary' : 'ghost'}
              onClick={() => {
                if (mode !== id) {
                  if (live) {
                    switchLive()
                  }
                  route.reset(id)
                }
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        {!live && (
          <select
            aria-label={t('unfold.consult.agent', 'AI provider')}
            className="rounded-md border bg-background px-2 py-1 text-xs"
            disabled={busy || finished || reviewing}
            value={agent}
            onChange={(event) =>
              route.setAgent(event.target.value === 'claude' ? 'claude' : 'codex')
            }
          >
            <option value="codex">{t('unfold.consult.codex', 'Codex')}</option>
            <option value="claude">{t('unfold.consult.claude', 'Claude')}</option>
          </select>
        )}
      </div>
      {mode === 'manual' && !busy && !finished && !locked && (
        <Button
          size="xs"
          className="mt-2"
          variant="outline"
          aria-pressed={live}
          onClick={switchLive}
        >
          {live
            ? t('unfold.consult.back', 'Use read-only answers')
            : t('unfold.consult.direct', 'Send directly to agents instead')}
        </Button>
      )}
    </>
  )
}
function ConsultInfo({ route, chats, selected }: Pick<Props, 'route' | 'chats' | 'selected'>) {
  const t = useTranslate()
  const { direct, mode, agent } = route
  const reviewing = route.stage === 'review'
  return (
    <>
      <p className="mt-4 mb-2">
        {mode === 'auto'
          ? t(
              'unfold.consult.autoHelp',
              'I’ll choose up to three related chats, ask a focused question about each and combine the answers.'
            )
          : mode === 'pick'
            ? t(
                'unfold.consult.pickHelp',
                'Check the suggested chats and questions before continuing.'
              )
            : t('unfold.consult.manualHelp', 'Select up to six chats to compare their answers.')}
      </p>
      {mode !== 'manual' && (
        <label className="my-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={direct}
            onChange={(event) => {
              if (reviewing) {
                route.reset(mode)
              }
              route.setDirect(event.target.checked)
            }}
          />
          {t('unfold.consult.live', 'Ask idle agents in their chats')}
        </label>
      )}
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        {mode !== 'manual' && (
          <>
            {t(
              'unfold.consult.scope',
              'The selected AI receives titles and short excerpts from up to 40 project chats for matching.'
            )}{' '}
          </>
        )}
        {direct
          ? t(
              'unfold.consult.cost',
              '{{agent}} matches chats and combines replies. Selected agents receive your question and a focused follow-up. Their normal tools, permissions and costs apply.',
              { agent: agent === 'codex' ? 'Codex' : 'Claude' }
            )
          : t(
              'unfold.consult.privacy',
              '{{agent}} receives your question and recent text from the chosen chats. Read-only AI calls may cost money.',
              { agent: agent === 'codex' ? 'Codex' : 'Claude' }
            )}
      </p>
      {direct &&
        (!chats.some(idleChat) ||
          selected.some((key) => !chats.some((line) => line.key === key && idleChat(line)))) && (
          <p role="status">
            {t(
              'unfold.consult.idle',
              'Live questions require idle, open native chats. Remove unavailable chats or turn off live questions.'
            )}
          </p>
        )}
    </>
  )
}
function ReviewPicks({
  route,
  selected,
  chats,
  remove
}: Pick<Props, 'route' | 'selected' | 'chats' | 'remove'>) {
  const t = useTranslate()
  const { plan } = route
  const reviewing = route.stage === 'review'
  return (
    <div className="space-y-2">
      {reviewing && !plan.length && (
        <p role="status">
          {t(
            'unfold.consult.noMatch',
            'No close match. Select chats yourself or rephrase the question.'
          )}
        </p>
      )}
      {selected.map((key) => {
        const row = chats.find((line) => line.key === key)
        const pick = plan.find((item) => item.key === key)
        return (
          <section className="rounded-md border p-3" key={key}>
            <div className="flex items-start justify-between gap-2">
              <strong className="break-words">
                {row
                  ? threadRowTitle(row.thread, undefined, t)
                  : t('unfold.consult.gone', 'Chat no longer available')}
              </strong>
              <Button type="button" size="xs" variant="ghost" onClick={() => remove(key)}>
                {t('unfold.consult.remove', 'Remove')}
              </Button>
            </div>
            {pick && (
              <>
                <p className="my-1 text-xs text-muted-foreground">{pick.reason}</p>
                <p>
                  <span className="font-medium">
                    {t('unfold.consult.focus', 'Question for this chat')}
                  </span>{' '}
                  · {pick.focus}
                </p>
              </>
            )}
          </section>
        )
      })}
      {selected.length > 6 && (
        <p role="alert">{t('unfold.consult.limit', 'Select up to six chats.')}</p>
      )}
    </div>
  )
}
function ConsultResults({ route, chats, visit }: Pick<Props, 'route' | 'chats' | 'visit'>) {
  const t = useTranslate()
  const { stage, results, direct, answer } = route
  const successes = results.filter((row) => row.answer)
  return (
    <div aria-live="polite" className="mt-4 space-y-3">
      {stage === 'stopped' && (
        <p>
          {t(
            'unfold.consult.stopped',
            'Stopped here. Submitted questions and calls may still run and incur costs.'
          )}
        </p>
      )}
      {stage === 'partial' && (
        <p>
          {successes.length === results.length
            ? t(
                'unfold.consult.partial',
                'Couldn’t combine the replies. Compare the answers below.'
              )
            : t('unfold.consult.gaps', '{{found}} of {{count}} chats answered. Check {{names}}.', {
                found: successes.length,
                count: results.length,
                names: results
                  .filter((row) => row.failed)
                  .map((row) => row.title)
                  .join(', ')
              })}
        </p>
      )}
      {answer && (
        <section className="space-y-2 rounded-lg bg-muted/50 p-4">
          <h2 className="font-semibold">{t('unfold.consult.summary', 'Combined answer')}</h2>
          <p className="whitespace-pre-wrap break-words">{answer}</p>
        </section>
      )}
      {results.map((row) => {
        const line = chats.find((item) => item.key === row.key)
        return (
          <section className="space-y-2 border-t pt-3" key={row.key}>
            <div className="flex items-center justify-between gap-2">
              <strong className="break-words">
                {row.answer && `[${successes.indexOf(row) + 1}] `}
                {row.title}
              </strong>
              {line && (
                <Button size="xs" variant="outline" onClick={() => visit(line)}>
                  {t('unfold.lead.visit', 'Open chat')}
                  <ArrowUpRight className="size-3" />
                </Button>
              )}
            </div>
            {row.focus && <p className="text-xs text-muted-foreground">{row.focus}</p>}
            {row.answer ? (
              <>
                <p className="whitespace-pre-wrap break-words">{row.answer}</p>
                {row.quote ? (
                  <blockquote className="break-words border-l-2 pl-3 text-xs text-muted-foreground">
                    <Check className="mr-1 inline size-3" />
                    {row.preview
                      ? t('unfold.consult.preview', 'From the latest preview')
                      : t('unfold.consult.excerpt', 'From the conversation')}{' '}
                    · “{row.quote}”
                  </blockquote>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t('unfold.consult.matched', 'Matched to this question by its reference.')}
                  </p>
                )}
              </>
            ) : row.failed && direct ? (
              <p>
                {t(
                  'unfold.consult.unconfirmed',
                  'No verified reply. Check the original chat before sending again.'
                )}
              </p>
            ) : row.failed ? (
              <p>
                {t(
                  'unfold.consult.missing',
                  'No supported answer. Check the chat or the provider.'
                )}
              </p>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}
