import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { ProjectView, ProjectOffer } from '#shared/unfold/unfold-contract'
import { askUnfold } from '../connection/unfold-client'
import { useUnfoldNow, useUnfoldFollowed } from '../connection/use-unfold'
import { signInToUnfold } from '../connection/unfold-panel-route'
import { ProjectChoice } from '../project-panel/ProjectChoice'
import { chooseUnfoldProject, useUnfoldProjectOf } from '../project-panel/unfold-project-of'
import type { SidebarProject } from './project-rows'

type Props = { project: SidebarProject; draft: string; setDraft: (s: string) => void }
export function useLeadConnection(id?: string) {
  return useUnfoldNow(({ state }) => {
    if (!id || !state?.spaces?.length) {
      return state?.connection
    }
    const server = state.projects.find((row) => row.id === id)?.server
    return state.connection.server === server
      ? state.connection
      : state.spaces.find((space) => space.connection.server === server)?.connection
  })
}

export function ProjectLeadConversation({ project, draft, setDraft }: Props): React.JSX.Element {
  const t = useTranslate()
  useUnfoldFollowed()
  const ready = useUnfoldNow((now) => now.state?.connection.phase === 'ready')
  const repo = project.heading?.repo
  const name = project.heading?.label ?? project.unfold?.name ?? ''
  const { output, problem, alone } = useUnfoldProjectOf(
    ready
      ? {
          key: project.key,
          path: repo?.path ?? null,
          name,
          repoId: repo?.id ?? null,
          unfold: project.unfold
        }
      : null
  )
  const connection = useLeadConnection(output?.id)
  if (connection?.phase === 'ready' && output?.id) {
    return (
      <Conversation
        key={JSON.stringify([connection.server, connection.user, output.id])}
        id={output.id}
        draft={draft}
        setDraft={setDraft}
        demo={connection.demo}
      />
    )
  }
  if (ready && output?.choices.length) {
    return (
      <ProjectChoice
        name={name}
        here={output}
        onChoose={(id) => chooseUnfoldProject(project.key, id)}
      />
    )
  }
  return (
    <div className="flex flex-col items-start justify-center gap-4 overflow-auto scrollbar-sleek p-8">
      <h2 className="text-xl font-medium">
        {t('unfold.lead.intro', 'What needs your attention?')}
      </h2>
      <p className="text-sm text-muted-foreground">
        {problem ||
          (!ready
            ? t(
                'unfold.lead.connect',
                'Sign in to ask about work, review decisions and follow progress. You can already look through local chats.'
              )
            : t('unfold.lead.link', 'Choose a project in Work to start a conversation.'))}
      </p>
      {!ready ? (
        <Button onClick={signInToUnfold}>{t('unfold.lead.signIn', 'Sign in to Unfold')}</Button>
      ) : (
        alone && (
          <Button onClick={() => chooseUnfoldProject(project.key, '')}>
            {t('unfold.aloneChoose', 'Choose its project')}
          </Button>
        )
      )}
    </div>
  )
}
function agreement(part: ProjectOffer): string {
  return [part.title, part.brief, part.facts, part.text].filter(Boolean).join('\n\n')
}
function Conversation({
  id,
  draft,
  setDraft,
  demo
}: Omit<Props, 'project'> & { id: string; demo: boolean }): React.JSX.Element {
  const t = useTranslate()
  const { view, error, busy, end, perform, setError, setRevision } = useConversation(id, setDraft)
  const text = draft.trim()
  return (
    <div className="flex min-h-0 flex-col">
      <div
        className="min-h-0 flex-1 space-y-5 overflow-y-auto scrollbar-sleek p-6 text-sm"
        aria-live="polite"
      >
        {demo && <p>{t('unfold.lead.demo', 'Demo · No model calls or spending.')}</p>}
        {view?.problem && <p role="alert">{view.problem}</p>}
        {!view && !error && <p>{t('unfold.reading', 'Reading Unfold')}</p>}
        {view?.turns.length === 0 && (
          <div className="space-y-4 py-6">
            <h2 className="text-xl font-medium">
              {t('unfold.lead.intro', 'What needs your attention?')}
            </h2>
            <p>{view.goal || view.name}</p>
            {view.groups.map(
              (group) =>
                group.rows.length > 0 && (
                  <section key={group.key}>
                    <b>
                      {group.title} · {group.rows.length}
                    </b>
                    {group.rows.map((work) => (
                      <p className="mt-1" key={work.id}>
                        {work.title} {work.waitsFor}
                      </p>
                    ))}
                  </section>
                )
            )}
          </div>
        )}
        {view?.turns.map((turn) => (
          <section className="space-y-3 whitespace-pre-wrap break-words" key={turn.id}>
            {turn.text && (
              <p className="ml-auto w-fit max-w-[88%] rounded-2xl bg-muted px-4 py-2.5">
                {turn.text}
              </p>
            )}
            {turn.parts.map((part) => {
              if (part.kind === 'news') {
                return (
                  <p key={part.id}>
                    {part.title} · {part.chip} {part.waitsFor}
                  </p>
                )
              }
              if (part.kind !== 'offer') {
                return <p key={part.kind + part.text}>{part.text}</p>
              }
              return (
                <div className="space-y-3 rounded-xl border p-4" key={part.id}>
                  <p>{agreement(part)}</p>
                  {part.state === 'open' && view.mayTalk ? (
                    <div className="flex flex-wrap gap-2">
                      {[true, false].map((yes) => (
                        <Button
                          key={String(yes)}
                          className="h-auto whitespace-normal"
                          disabled={busy || !!error || view.answering}
                          size="sm"
                          variant={yes ? 'default' : 'outline'}
                          onClick={() =>
                            void perform(async () => {
                              const latest = await askUnfold('project', { id })
                              const current = latest.turns
                                .find((row) => row.id === turn.id)
                                ?.parts.find((row) => row.kind === 'offer' && row.id === part.id)
                              if (
                                latest.id !== id ||
                                latest.turns.find((r) => r.id === turn.id)?.stopped ||
                                !latest.mayTalk ||
                                latest.answering ||
                                current?.kind !== 'offer' ||
                                current.state !== 'open' ||
                                current.label !== part.label ||
                                current.workItemId !== part.workItemId ||
                                agreement(current) !== agreement(part)
                              ) {
                                setError(
                                  t(
                                    'unfold.coordination.expired',
                                    'This request changed or is no longer available. Review its current status before deciding.'
                                  )
                                )
                                return latest
                              }
                              return askUnfold('project-decide', {
                                id,
                                offer: part.id,
                                yes,
                                agreed: agreement(part)
                              })
                            })
                          }
                        >
                          {yes ? part.label : t('unfold.lead.decline', 'Decline')}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p>{part.said || part.state}</p>
                  )}
                </div>
              )
            })}
            {turn.doing && <p>{turn.doing}</p>}
          </section>
        ))}
        <div ref={end} />
      </div>
      {error && (
        <div role="alert" className="mx-5 space-y-2 break-words text-sm">
          {error}
          <Button
            variant="outline"
            onClick={() => {
              setError('')
              setRevision((n) => n + 1)
            }}
          >
            {t('unfold.lead.refresh', 'Check current status')}
          </Button>
        </div>
      )}
      {view?.mayTalk && (
        <div className="space-y-3 p-5">
          {!draft && !view.answering && (
            <div className="flex flex-wrap gap-2">
              {[
                t('unfold.lead.status', 'What is blocked?'),
                t('unfold.lead.review', 'What can I review?')
              ].map((prompt) => (
                <Button key={prompt} size="xs" variant="outline" onClick={() => setDraft(prompt)}>
                  {prompt}
                </Button>
              ))}
            </div>
          )}
          <form
            className="flex items-end gap-2 rounded-xl border bg-muted/40 p-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (text && !view.answering) {
                void perform(() => askUnfold('project-say', { id, text }), true)
              }
            }}
          >
            <textarea
              aria-label={t('unfold.lead.ask', 'Ask the project lead')}
              placeholder={t('unfold.lead.ask', 'Ask the project lead')}
              className="min-w-0 flex-1 resize-none bg-transparent text-sm"
              maxLength={4000}
              value={draft}
              disabled={busy}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />
            {view.answering ? (
              <Button
                type="button"
                disabled={busy || !!error}
                onClick={() => void perform(() => askUnfold('project-stop', { id }))}
                aria-label={t('unfold.lead.stop', 'Stop response')}
              >
                <Square className="size-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={!text || busy || !!error}
                aria-label={t('unfold.lead.send', 'Send message')}
              >
                <ArrowUp className="size-4" />
              </Button>
            )}
          </form>
          <p className="text-xs text-muted-foreground">
            {view.name} · {t('unfold.lead.only', 'Only your message goes to Unfold.')}
          </p>
        </div>
      )}
    </div>
  )
}

function useConversation(id: string, setDraft: Props['setDraft']) {
  const [view, setView] = useState<ProjectView>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const end = useRef<HTMLDivElement>(null)
  const generation = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    if (busy || error) {
      return
    }
    let timer: ReturnType<typeof setTimeout>
    let active = true
    const request = ++generation.current
    async function read(): Promise<void> {
      try {
        const result = await askUnfold('project', { id })
        if (!active || generation.current !== request) {
          return
        }
        setView(result)
        timer = setTimeout(() => void read(), result.answering ? 1500 : 30000)
      } catch (reason) {
        if (active && generation.current === request) {
          setError(String(reason))
        }
      }
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id, revision, busy, error])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [view?.turns.length, view?.answering])
  async function perform(action: () => Promise<ProjectView>, sent = false): Promise<void> {
    if (pending.current || busy || error) {
      return
    }
    pending.current = true
    generation.current++
    setBusy(true)
    try {
      const next = await action()
      setView(next)
      if (sent) {
        setDraft('')
      }
    } catch (reason) {
      setError(String(reason))
    }
    pending.current = false
    setBusy(false)
  }
  return { view, error, busy, end, perform, setError, setRevision }
}
