import { useState } from 'react'
import { createNonSecureContextUuid as uid } from '#shared/identifiers/non-secure-context-uuid'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { changed, latest, type Evidence, type Note } from './lead-book'
import { RoutingRules, ShareNote, type Exchange } from './LeadRouting'
export type { Exchange, Transfer } from './LeadRouting'
import { destination, placeOf } from './lead-session-info'
import type { Chat } from './LeadDialogue'

export type Editor = {
  title: string
  text: string
  id?: string
  inputs: Evidence[]
  question?: string
}
export function LeadLibrary({ chat, exchange }: { chat: Chat; exchange: Exchange }) {
  const t = useTranslate()
  const { book } = chat.log
  const [filter, search] = useState('')
  const used = chat.picked.length + chat.references.length
  const limit = 40
  const room = limit - chat.references.length
  const matches = chat.chats.filter(
    (line) =>
      !filter ||
      `${destination(line, t).label} ${placeOf(line, t)}`
        .toLocaleLowerCase()
        .includes(filter.trim().toLocaleLowerCase())
  )
  return (
    <div className="space-y-4 pb-4">
      <h2 className="text-lg font-semibold">
        {t('unfold.library.title', 'Project context')} · {used} / {limit}
      </h2>
      <p>
        {t(
          'unfold.library.privacy',
          'Saved on this device for this profile and project. Only checked sources go to the model. Start with none or choose up to 40.'
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => chat.setTab('conversation')}>
          {t('unfold.library.back', 'Return to conversation')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            chat.pick([])
            chat.selectNotes([])
            chat.includeHistory([])
          }}
        >
          {t('unfold.library.clear', 'Clear selection')}
        </Button>
      </div>
      <RoutingRules chat={chat} />
      <ShareNote chat={chat} exchange={exchange} />
      {!!chat.turns.length && (
        <details>
          <summary className="cursor-pointer">
            {t('unfold.library.history', 'Earlier questions and answers')} · {chat.history.length}
          </summary>
          {chat.turns.slice(-3).map((turn) => (
            <label key={turn.id} className="mt-2 flex items-start gap-2">
              <input
                type="checkbox"
                checked={chat.history.includes(turn.id)}
                onChange={() =>
                  chat.includeHistory((ids) =>
                    ids.includes(turn.id) ? ids.filter((i) => i !== turn.id) : [...ids, turn.id]
                  )
                }
              />
              <span className="whitespace-pre-wrap">
                {turn.question.slice(0, 1200)}
                <br />
                {turn.answer.slice(0, 1200)}
              </span>
            </label>
          ))}
          <details className="my-2">
            <summary className="cursor-pointer">
              {t('unfold.library.clearTurns', 'Clear local conversation')}
            </summary>
            <Button
              variant="destructive"
              size="sm"
              disabled={!!chat.pending || chat.saving}
              onClick={chat.clearTurns}
            >
              {t(
                'unfold.library.deleteTurns',
                'Delete questions, answers and their copies of sources'
              )}
            </Button>
          </details>
        </details>
      )}
      <NoteEditor chat={chat} />
      {book.notes.map((n) => (
        <NoteHistory chat={chat} n={n} key={n.id} used={used} limit={limit} />
      ))}{' '}
      <section className="space-y-3 border-t pt-3">
        <h3 className="font-semibold">
          {t('unfold.library.chats', 'Chat excerpts')} · {chat.picked.length}
        </h3>
        <Input
          value={filter}
          onChange={(e) => search(e.target.value)}
          aria-label={t('unfold.coordination.find', 'Search chats, folders or Work Items')}
          placeholder={t('unfold.coordination.find', 'Search chats, folders or Work Items')}
        />
        {matches.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => chat.pick(matches.slice(0, room).map((l) => l.key))}
          >
            {t('unfold.library.use', 'Select first {{count}} matches', {
              count: Math.min(room, matches.length)
            })}
          </Button>
        )}
        {matches.map((line) => {
          const checked = chat.picked.includes(line.key)
          return (
            <label key={line.key} className="flex items-start gap-3 wrap-anywhere">
              <input
                type="checkbox"
                className="mt-1"
                checked={checked}
                disabled={!checked && used >= limit}
                onChange={() =>
                  chat.pick((keys) =>
                    checked ? keys.filter((k) => k !== line.key) : [...keys, line.key]
                  )
                }
              />
              <span>
                {destination(line, t).label}
                <span className="block text-xs text-muted-foreground">{placeOf(line, t)}</span>
              </span>
            </label>
          )
        })}
      </section>
    </div>
  )
}

async function importExcerpt(
  file: File,
  t: ReturnType<typeof useTranslate>,
  warn: (message: string) => void,
  setEditor: Chat['setEditor']
) {
  warn('')
  if (file.size > 3200 || !/\.(txt|md|csv)$/i.test(file.name)) {
    warn(
      t('unfold.library.size', 'Choose a text, Markdown or CSV excerpt of up to 800 characters.')
    )
    return
  }
  const text = await file.text().catch(() => null)
  if (text === null) {
    warn(
      t('unfold.library.unreadable', 'Could not read the file. Check access and choose it again.')
    )
    return
  }
  if (text.length > 800 || text.includes('\0')) {
    warn(
      t('unfold.library.size', 'Choose a text, Markdown or CSV excerpt of up to 800 characters.')
    )
    return
  }
  setEditor((previous) => previous ?? { title: file.name.slice(0, 160), text, inputs: [] })
}
function NoteEditor({ chat }: { chat: Chat }) {
  const t = useTranslate()
  const { change } = chat.log
  const { editor, setEditor } = chat
  const [error, warn] = useState('')
  function save() {
    if (!editor?.text.trim() || !editor.title.trim()) {
      return
    }
    const version = { at: Date.now(), text: editor.text, inputs: editor.inputs }
    const updated = change((old) => {
      const prior = old.notes.find((n) => n.id === editor.id)
      const next: Note = {
        ...prior,
        id: prior?.id ?? uid(),
        title: editor.title.trim(),
        versions: [...(prior?.versions ?? []), version]
      }
      return { ...old, notes: [next, ...old.notes.filter((n) => n.id !== next.id)] }
    })
    if (updated) {
      chat.selectNotes((items) => items.filter((n) => n.note !== editor.id))
      setEditor(undefined)
    }
  }
  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const first = e.currentTarget.files?.item(0)
    e.currentTarget.value = ''
    if (first) {
      void importExcerpt(first, t, warn, setEditor)
    }
  }
  return (
    <section className="space-y-3 border-t pt-3">
      <h3 className="font-semibold">
        {t('unfold.library.knowledge', 'Notes, instructions and reports')}
      </h3>
      {editor ? (
        <div className="space-y-2">
          <Input
            maxLength={160}
            aria-label={t('unfold.library.name', 'Title')}
            placeholder={t('unfold.library.name', 'Title')}
            value={editor.title}
            onChange={(e) => setEditor({ ...editor, title: e.target.value })}
          />
          <Textarea
            className="min-h-36"
            aria-label={t('unfold.library.content', 'Note text')}
            maxLength={8000}
            value={editor.text}
            onChange={(e) => setEditor({ ...editor, text: e.target.value })}
          />
          <p className="text-xs">
            {t(
              'unfold.library.count',
              '{{count}} characters. Notes up to 800 characters can be used as sources.',
              { count: editor.text.length }
            )}
          </p>
          <Button
            size="sm"
            onClick={save}
            disabled={!editor.title.trim() || !editor.text.trim() || editor.text.length > 8000}
          >
            {t('unfold.library.save', 'Save version')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditor(undefined)}>
            {t('unfold.library.cancel', 'Cancel')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setEditor({ title: '', text: '', inputs: [] })}
          >
            {t('unfold.library.add', 'Add a note')}
          </Button>
          <input
            type="file"
            className="max-w-full text-xs file:mr-2 file:cursor-pointer file:rounded-md file:border file:bg-muted file:px-3 file:py-2"
            aria-label={t('unfold.library.upload', 'Import a short text file')}
            accept=".txt,.md,.csv"
            onChange={onFile}
          />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
function NoteHistory({
  chat,
  n,
  used,
  limit
}: {
  chat: Chat
  n: Note
  used: number
  limit: number
}) {
  const locale = useIntlLocale()
  const t = useTranslate()
  const { book, change } = chat.log
  const { editor, setEditor } = chat
  function editNote(n: Note) {
    const revision = n.versions.at(-1)!
    setEditor({ id: n.id, title: n.title, text: revision.text, inputs: revision.inputs })
  }
  function replace(n: Note, patch: Partial<Note>) {
    change((old) => ({
      ...old,
      notes: old.notes.map((x) => (x.id === n.id ? { ...x, ...patch } : x))
    }))
  }
  const ref = latest(n)
  const active = chat.references.some((c) => c.note === n.id)
  const last = n.versions.at(-1)!
  const baseline = n.approved ? n.versions[n.approved - 1] : undefined
  const affected = book.jobs.filter((j) =>
    j.context.some((c) => c.note === n.id && c.revision !== ref.revision)
  )
  const outdated = changed(last.inputs, book.notes, chat.activity)
  return (
    <article className="space-y-2 border-t pt-2 wrap-anywhere" key={n.id}>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={active}
          disabled={!active && (used >= limit || last.text.length > 800)}
          onChange={() =>
            chat.selectNotes((rows) =>
              active ? rows.filter((r) => r.note !== n.id) : [...rows, ref]
            )
          }
        />
        {n.title} ·{' '}
        {t('unfold.library.version', 'Version {{number}}', { number: n.versions.length })}
      </label>
      {!!affected.length && (
        <Button size="sm" variant="link" onClick={() => chat.setTab('tasks')}>
          {t('unfold.library.affected', 'Assignments using older versions')} · {affected.length}
        </Button>
      )}
      {!!outdated.length && (
        <p>
          {t('unfold.library.outdated', 'Changed or unavailable sources')} ·{' '}
          {outdated.map((c) => c.title).join(', ')}
        </p>
      )}
      {baseline && baseline !== last && (
        <section className="space-y-1 text-xs">
          <b>
            {t('unfold.library.compare', 'Compared with approved version')} {n.approved}
          </b>
          {last.inputs.map((input) => {
            const old = baseline.inputs.find((c) => c.key === input.key)
            return (
              <p key={input.key}>
                {!old
                  ? t('unfold.library.added', 'Added')
                  : old.at !== input.at || old.text !== input.text
                    ? t('unfold.coordination.changed', 'Changed')
                    : t('unfold.library.same', 'Unchanged')}{' '}
                · {input.title}{' '}
                {input.partial && t('unfold.coordination.incomplete', 'Partial history')}
              </p>
            )
          })}
          {baseline.inputs
            .filter((old) => !last.inputs.some((c) => c.key === old.key))
            .map((old) => (
              <p key={old.key}>
                {t('unfold.library.omitted', 'Missing from current version')} · {old.title}
              </p>
            ))}
        </section>
      )}
      <details>
        <summary className="cursor-pointer text-xs">
          {t('unfold.library.versions', 'View and compare versions')}
        </summary>
        {n.versions.map((v, i) => (
          <section className="my-2 rounded-lg bg-muted p-3" key={v.at}>
            <b>
              v{i + 1} · {new Date(v.at).toLocaleString(locale)}
            </b>{' '}
            {n.approved === i + 1 && t('unfold.library.approved', 'Approved copy')}
            <p className="whitespace-pre-wrap">{v.text}</p>
            {v.inputs.map((input) => (
              <p key={input.key} className="text-xs">
                {input.title} · {input.at && new Date(input.at).toLocaleString(locale)}
              </p>
            ))}
          </section>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={!!editor} onClick={() => editNote(n)}>
            {t('unfold.library.edit', 'Edit')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => replace(n, { approved: n.versions.length })}
          >
            {t('unfold.library.approve', 'Mark current version approved')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const link = document.createElement('a')
              link.href = URL.createObjectURL(
                new Blob([last.text], { type: 'text/markdown;charset=utf-8' })
              )
              link.download = `${n.title.replace(/[^\p{L}\d _-]/gu, '_')}.md`
              link.click()
              setTimeout(() => URL.revokeObjectURL(link.href), 1000)
            }}
          >
            {t('unfold.library.export', 'Export Markdown')}
          </Button>
          <details>
            <summary className="cursor-pointer">
              {t('unfold.library.delete', 'Delete note and versions')}
            </summary>
            <p>
              {t('unfold.library.copies', 'Copies in earlier answers, drafts and exports remain.')}
            </p>
            <Button
              variant="destructive"
              size="sm"
              disabled={editor?.id === n.id}
              onClick={() => {
                if (
                  change((b) => ({
                    ...b,
                    notes: b.notes.filter((note) => note.id !== n.id)
                  }))
                ) {
                  chat.selectNotes((rows) => rows.filter((r) => r.note !== n.id))
                }
              }}
            >
              {t('unfold.library.confirmDelete', 'Delete all versions')}
            </Button>
          </details>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              replace(n, {
                repeat: n.repeat
                  ? undefined
                  : { days: 7, due: Date.now() + 604800000, question: n.title }
              })
            }
          >
            {n.repeat
              ? t('unfold.library.stop', 'Remove reminder')
              : t('unfold.library.weekly', 'Remind me weekly')}
          </Button>
        </div>
      </details>
      {n.repeat && (
        <Button
          size="sm"
          variant="outline"
          disabled={!!chat.draft}
          onClick={() => {
            chat.setDraft(n.repeat!.question)
            chat.selectTarget('here')
            chat.setTab('conversation')
            replace(n, { repeat: { ...n.repeat!, due: Date.now() + 604800000 } })
          }}
        >
          {t('unfold.library.renew', 'Prepare update')} ·{' '}
          {new Date(n.repeat.due).toLocaleDateString(locale)}
        </Button>
      )}
    </article>
  )
}
