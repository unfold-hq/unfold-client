import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { changed, latest, type Revision } from './lead-book'
import type { Chat } from './LeadDialogue'

export function DecisionExport() {
  const t = useTranslate()
  const [text, change] = useState('')
  const [link, setLink] = useState('')
  const [date, select] = useState(() => new Date().toISOString().slice(0, 10))
  const url = URL.canParse(link) ? new URL(link) : null
  const valid =
    !link ||
    (!!url &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.href === link.trim())
  const output = [date, text.trim(), link.trim()].filter(Boolean).join('\n\n')
  return (
    <details className="space-y-2">
      <summary className="cursor-pointer">
        {t('unfold.decision.export', 'Prepare a decision for a colleague')}
      </summary>
      <p className="text-xs">
        {t(
          'unfold.decision.safe',
          'Write only what the recipient may see. Check the public reference and text. This saves a separate file without chat details or access grants.'
        )}
      </p>
      <Input
        type="date"
        value={date}
        aria-label={t('unfold.decision.date', 'Decision date')}
        onChange={(e) => select(e.target.value)}
      />
      <Textarea
        value={text}
        maxLength={2000}
        aria-label={t('unfold.library.decision', 'Decision text only')}
        onChange={(e) => change(e.target.value)}
      />
      <Input
        aria-label={t('unfold.decision.public', 'Optional public HTTPS reference')}
        placeholder={t('unfold.decision.public', 'Optional public HTTPS reference')}
        value={link}
        onChange={(e) => setLink(e.target.value)}
      />
      {!valid && (
        <p role="alert">
          {t(
            'unfold.decision.invalid',
            'Use a full public HTTPS address without credentials, query or fragment.'
          )}
        </p>
      )}
      <h3 className="font-medium">{t('unfold.decision.sees', 'Recipient preview')}</h3>
      <p className="bg-muted rounded-lg p-3 whitespace-pre-wrap">{output}</p>
      <Button
        size="sm"
        variant="outline"
        disabled={!valid || !date || !text.trim()}
        onClick={() => {
          const a = document.createElement('a')
          a.href = URL.createObjectURL(new Blob([output], { type: 'text/plain;charset=utf-8' }))
          a.download = `decision-${date}.txt`
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        }}
      >
        {t('unfold.decision.save', 'Save just this text')}
      </Button>
    </details>
  )
}

export function Impact({ chat }: { chat: Chat }) {
  const t = useTranslate()
  const [query, search] = useState('')
  const { book, update } = chat.log
  const rows = book.notes.flatMap((n) =>
    n.versions.flatMap((v, i) => {
      const version = i + 1
      const jobs = book.jobs.filter((j) =>
        j.context.some((c) => c.note === n.id && c.revision === version)
      )
      const turns = chat.turns.filter((r) =>
        r.read?.some((c) => c.note === n.id && c.revision === version)
      )
      const names = jobs.flatMap((j) => [j.text, typeof j.to === 'string' ? '' : j.to.label])
      const words = [n.title, v.text, ...names, ...turns.map((r) => r.question)]
        .join(' ')
        .toLowerCase()
      return words.includes(query.trim().toLowerCase()) ? [{ n, version, v, jobs, turns }] : []
    })
  )
  return (
    <details className="space-y-2">
      <summary className="cursor-pointer">
        {t('unfold.impact.search', 'Find a decision and its assignments')} ·{' '}
        {rows.reduce((sum, r) => sum + (r.version < r.n.versions.length ? r.jobs.length : 0), 0)}{' '}
        {t('unfold.library.affected', 'Assignments using older versions')}
      </summary>
      <Input
        aria-label={t('unfold.impact.query', 'Search all versions, questions and destinations')}
        placeholder={t('unfold.impact.query', 'Search all versions, questions and destinations')}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {rows.map(({ n, version, v, jobs, turns }) => (
        <section className="space-y-2 border-t pt-2" key={`${n.id}-${version}`}>
          <b>
            {n.title} · {t('unfold.library.version', 'Version {{number}}', { number: version })}
          </b>
          {version < n.versions.length && (
            <p>
              {t('unfold.impact.older', 'Superseded by v{{number}}', { number: n.versions.length })}
            </p>
          )}
          <p className="whitespace-pre-wrap">{v.text}</p>
          {turns.map((r) => (
            <details key={r.id}>
              <summary className="cursor-pointer">{r.question}</summary>
              <p>{r.answer}</p>
            </details>
          ))}
          {jobs.map((j) => (
            <div key={j.id} className="space-y-1">
              <p>
                {typeof j.to !== 'string' && j.to.label} · {j.text}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  chat.setFocusJob(j.id)
                  chat.setTab('tasks')
                }}
              >
                {t('unfold.impact.review', 'Review assignment and destination')}
              </Button>
              {j.state === 'draft' && version < n.versions.length && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={latest(n).text!.length > 800}
                  onClick={() =>
                    update(j.id, {
                      confirmed: false,
                      access: undefined,
                      revision: (j.revision ?? 1) + 1,
                      context: j.context.map((c) => (c.note === n.id ? latest(n) : c))
                    })
                  }
                >
                  {t('unfold.impact.replace', 'Update draft to v{{number}}', {
                    number: n.versions.length
                  })}
                </Button>
              )}
            </div>
          ))}
        </section>
      ))}
    </details>
  )
}

function paragraphs(r: Revision) {
  return r.text
    .split(/\n\s*\n/u)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => {
      const specific = r.facts
        ?.filter((f) => text.includes(f.statement))
        .flatMap((f) => (r.inputs[f.index] ? [r.inputs[f.index]] : []))
      return { text, inputs: specific?.length ? specific : r.inputs }
    })
}
export function Paragraphs({
  before,
  current,
  chat
}: {
  before: Revision
  current: Revision
  chat: Chat
}) {
  const t = useTranslate()
  const old = paragraphs(before)
  const next = paragraphs(current)
  const matched = new Set<number>()
  const pairs = old.map((p) => {
    const index = next.findIndex((q, i) => !matched.has(i) && p.text === q.text)
    if (index !== -1) {
      matched.add(index)
    }
    const stale = p.inputs.filter((c) => {
      const now = current.inputs.find((input) => input.key === c.key)
      return (
        !now ||
        now.partial ||
        now.at !== c.at ||
        now.revision !== c.revision ||
        now.text !== c.text ||
        changed([c], chat.log.book.notes, chat.activity).length
      )
    })
    return { p, removed: index === -1, stale }
  })
  return (
    <div className="space-y-2">
      {pairs.map(({ p, removed, stale }, i) =>
        removed || stale.length ? (
          <section className="border-l pl-2" key={JSON.stringify([p.text, i])}>
            <b>
              {removed
                ? t('unfold.versions.removed', 'Previous passage')
                : t('unfold.versions.recheck', 'Unchanged conclusion needs new evidence')}
            </b>
            <p className="whitespace-pre-wrap">{p.text}</p>
            {p.inputs.map((source) => (
              <details key={source.key}>
                <summary className="cursor-pointer">
                  {source.title} ·{' '}
                  {stale.includes(source)
                    ? t('unfold.versions.old', 'Old evidence')
                    : t('unfold.library.same', 'Unchanged')}
                </summary>
                <p className="whitespace-pre-wrap">{source.text}</p>
              </details>
            ))}
          </section>
        ) : null
      )}
      {next.map(({ text, inputs }, i) =>
        matched.has(i) ? null : (
          <section className="bg-muted p-2" key={JSON.stringify([text, i])}>
            <b>{t('unfold.versions.new', 'New passage')}</b>
            <p className="whitespace-pre-wrap">{text}</p>
            {inputs.map((c) => (
              <details key={c.key}>
                <summary className="cursor-pointer">{c.title}</summary>
                {c.text}
              </details>
            ))}
          </section>
        )
      )}
    </div>
  )
}
