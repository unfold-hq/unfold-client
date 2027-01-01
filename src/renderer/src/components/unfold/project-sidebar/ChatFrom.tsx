import { useChatFrom } from './use-chat-from'
import {
  ArrowLeft,
  ArrowUpRight,
  Compass,
  MessagesSquare,
  Search,
  SlidersHorizontal
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { projectNameOf, type SidebarProject, type ThreadLine } from './project-rows'
import { extract } from './use-consultation'

export type ChatSeed = {
  sources: { key: string; title: string; quote?: string; focus?: string }[]
  question?: string
  answer?: string
  target?: string
  snippet?: boolean
}
export type Props = {
  hidden: boolean
  frontKey?: string
  project: SidebarProject
  seed: ChatSeed
  close: () => void
  visit: (line: ThreadLine) => void
  folder: (line: ThreadLine) => string
  remember: (pane: string, lines: ThreadLine[]) => boolean
}

export function ChatFrom(props: Props) {
  const { project, seed, close, visit } = props
  const state = useChatFrom(props)
  const {
    t,
    question,
    preview,
    value,
    opening,
    title,
    busy,
    reset,
    setText,
    setReview,
    route,
    chats
  } = state
  return (
    <Dialog
      open={!props.hidden}
      onOpenChange={(show) => {
        if (!show && !opening) {
          close()
        }
      }}
    >
      <DialogContent
        size="flush"
        showCloseButton={!opening}
        className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl"
      >
        <div className="flex items-center gap-3 border-b px-6 py-4 pr-12">
          {preview ? (
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={t('unfold.from.back', 'Change sources')}
              onClick={reset}
            >
              <ArrowLeft />
            </Button>
          ) : (
            <MessagesSquare className="size-5" />
          )}
          <DialogTitle>{preview ? t('unfold.from.review', 'Review context') : title}</DialogTitle>
          <DialogDescription className="min-w-0 break-words">
            {projectNameOf(project)}
          </DialogDescription>
        </div>
        <div className="min-h-0 overflow-y-auto scrollbar-sleek px-6 py-5 text-sm">
          {preview ? (
            <div className="space-y-4">
              <p className="break-words font-medium">{question}</p>
              <Textarea
                aria-label={t('unfold.from.summary', 'Starting context')}
                className="min-h-52"
                disabled={busy}
                value={value}
                onChange={(event) => {
                  setReview(preview)
                  setText(event.target.value)
                }}
              />
              {preview.snippet && (
                <p className="text-xs text-muted-foreground">
                  {t('unfold.from.partial', 'Some sources were available only as short previews.')}
                </p>
              )}
              {route.stage === 'partial' && (
                <p role="alert">
                  {t(
                    'unfold.from.skipped',
                    'Some results are missing. Check which sources are included below.'
                  )}
                </p>
              )}
              {preview.sources.map((row, i) => {
                const line = chats.find((item) => item.key === row.key)
                return (
                  <div key={row.key} className="border-t pt-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-auto whitespace-normal text-left"
                      disabled={!line || busy}
                      onClick={() => line && visit(line)}
                    >
                      [{i + 1}] {row.title}
                      <ArrowUpRight />
                    </Button>
                    {row.quote && (
                      <p className="pl-3 text-xs break-words text-muted-foreground">
                        “{row.quote}”
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <SourcePicker state={state} folder={props.folder} />
          )}
        </div>

        <ChatFooter state={state} seed={seed} close={close} />
      </DialogContent>
    </Dialog>
  )
}

type State = ReturnType<typeof useChatFrom>
function SourcePicker({ state, folder }: { state: State; folder: Props['folder'] }) {
  const {
    t,
    question,
    setQuestion,
    filter,
    setFilter,
    limit,
    showMore,
    selected,
    setSelected,
    notes,
    setNotes,
    expanded,
    expand,
    reasons,
    setReasons,
    byKey,
    busy,
    label,
    remaining,
    suggest
  } = state
  return (
    <>
      <label className="block">
        {t('unfold.from.topic', 'What should the new chat know?')}
        <Textarea
          className="mt-2 min-h-20"
          disabled={busy}
          value={question}
          maxLength={2000}
          placeholder={t(
            'unfold.from.example',
            'For example, collect decisions and open questions about onboarding.'
          )}
          onChange={(event) => {
            setQuestion(event.target.value)
            setReasons(new Map())
          }}
        />
      </label>
      <div className="mt-5 mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">
          {t('unfold.from.selected', 'Sources · {{count}} of 6', {
            count: selected.length
          })}
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !question.trim() || selected.length >= 6}
          onClick={() => void suggest()}
        >
          <Compass />
          {t('unfold.from.suggest', 'Suggest with Project lead')}
        </Button>
      </div>
      <div className="mb-2 flex items-center gap-2">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <Input
          type="search"
          placeholder={t('unfold.from.search', 'Search chats and folders')}
          aria-label={t('unfold.from.search', 'Search chats and folders')}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div className="divide-y">
        {[...selected, ...remaining.slice(0, limit).map((line) => line.key)].map((key) => {
          const line = byKey.get(key)
          const checked = selected.includes(key)
          const name = line ? label(line) : t('unfold.consult.gone', 'Chat no longer available')
          const source = checked && line ? extract(line, t) : null
          const detail = source
            ? !source.text
              ? t('unfold.from.empty', 'No readable text')
              : source.preview
                ? t('unfold.from.preview', 'Preview only')
                : t('unfold.from.recent', 'Recent messages')
            : null
          return (
            <div key={key} className="py-2">
              <div className="flex items-center gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-3 py-1">
                  <Checkbox
                    disabled={busy || (!checked && selected.length >= 6)}
                    checked={checked}
                    onCheckedChange={() =>
                      setSelected(
                        checked ? selected.filter((id) => id !== key) : [...selected, key]
                      )
                    }
                  />
                  <span className="min-w-0 break-words">
                    {name}
                    {line && folder(line) && (
                      <span className="ml-2 text-xs text-muted-foreground">{folder(line)}</span>
                    )}
                  </span>
                </label>
                {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
                {checked && (
                  <Button
                    variant="ghost-muted"
                    size="icon-sm"
                    aria-expanded={expanded.has(key)}
                    aria-label={t('unfold.from.refine', 'Focus for {{name}}', { name })}
                    onClick={() => {
                      const next = new Set(expanded)
                      if (next.has(key)) {
                        next.delete(key)
                      } else {
                        next.add(key)
                      }
                      expand(next)
                    }}
                  >
                    <SlidersHorizontal />
                  </Button>
                )}
              </div>
              {checked && reasons.has(key) && (
                <p className="pl-7 text-xs text-muted-foreground">{reasons.get(key)}</p>
              )}
              {checked &&
                (expanded.has(key) ? (
                  <Input
                    className="mt-1"
                    maxLength={2000}
                    disabled={busy}
                    placeholder={t('unfold.from.note', 'What matters in this chat?')}
                    aria-label={t('unfold.from.note', 'What matters in this chat?')}
                    value={notes.get(key) ?? ''}
                    onChange={(e) => setNotes(new Map(notes).set(key, e.target.value))}
                  />
                ) : (
                  <button
                    className="ml-7 block text-left text-xs break-words text-muted-foreground hover:text-foreground"
                    onClick={() => expand(new Set(expanded).add(key))}
                  >
                    {notes.get(key) || t('unfold.from.add', 'Add a focus for this chat')}
                  </button>
                ))}
            </div>
          )
        })}
      </div>
      {remaining.length > limit && (
        <Button variant="ghost" size="sm" onClick={() => showMore(limit + 40)}>
          {t('unfold.from.more', 'Show more chats')}
        </Button>
      )}
      {!remaining.length && filter && (
        <p className="py-2 text-muted-foreground">
          {t('unfold.from.none', 'No more matching chats.')}
        </p>
      )}
    </>
  )
}
function ChatFooter({ state, seed, close }: { state: State; seed: ChatSeed; close: () => void }) {
  const {
    t,
    preview,
    error,
    route,
    fail,
    previous,
    busy,
    setReview,
    setText,
    setQuestion,
    setSelected,
    opening,
    valid,
    value,
    submit,
    planning
  } = state
  return (
    <div className="space-y-3 border-t px-6 py-4">
      {(error || (!preview && (route.stage === 'failed' || route.finished))) && (
        <p role="alert" className="text-sm text-destructive">
          {error || fail}
        </p>
      )}
      {!preview && previous && !busy && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setReview(previous)
            setText(previous.answer ?? '')
            setQuestion(previous.question ?? '')
            setSelected(previous.sources.map((row) => row.key))
          }}
        >
          {t('unfold.from.restore', 'Restore previous draft')}
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        {preview
          ? seed.target
            ? t(
                'unfold.from.appendHint',
                'Adds this context to the current draft. Nothing is sent.'
              )
            : t(
                'unfold.from.unsent',
                'Opens an editable draft with the topic, context and source titles. Nothing is sent.'
              )
          : t(
              'unfold.from.cost',
              'Suggestions use short excerpts from up to 40 chats. Preparing context reads only selected chats. Both can incur model costs.'
            )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {(['codex', 'claude'] as const).map((agent) => (
          <Button
            key={agent}
            size="sm"
            variant={route.agent === agent ? 'secondary' : 'ghost-muted'}
            aria-pressed={route.agent === agent}
            disabled={busy}
            onClick={() => route.setAgent(agent)}
          >
            {agent === 'codex'
              ? t('unfold.consult.codex', 'Codex')
              : t('unfold.consult.claude', 'Claude')}
          </Button>
        ))}
        <div className="flex-1" />
        <Button variant="ghost" disabled={opening} onClick={close}>
          {busy ? t('unfold.from.stop', 'Stop') : t('unfold.from.cancel', 'Cancel')}
        </Button>
        <Button disabled={busy || (!preview ? !valid : !value.trim())} onClick={submit}>
          {planning
            ? t('unfold.consult.planning', 'Finding related chats…')
            : route.busy
              ? t('unfold.from.preparing', 'Preparing context…')
              : opening
                ? t('unfold.from.opening', 'Opening…')
                : preview
                  ? seed.target
                    ? t('unfold.from.append', 'Add to draft')
                    : t('unfold.from.open', 'Open new chat')
                  : t('unfold.from.prepare', 'Prepare context')}
        </Button>
      </div>
    </div>
  )
}
