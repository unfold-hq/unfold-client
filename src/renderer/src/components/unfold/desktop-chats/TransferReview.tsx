import type { TransferPreview } from '#shared/unfold/transfer'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'

export function TransferReview({
  data,
  expires,
  busy,
  cancel,
  accept
}: {
  data: TransferPreview
  expires: number
  busy: boolean
  cancel: () => void
  accept: () => void
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-background p-3 text-sm">
      <header>
        <h3 className="font-medium">{t('unfold.pickup.title', 'Continue on this computer')}</h3>
        <p className="text-muted-foreground">
          {t('unfold.pickup.until', 'Available until {{time}}', {
            time: new Date(expires).toLocaleTimeString(locale)
          })}
        </p>
      </header>
      <div className="break-all font-mono text-xs">
        {data.origin} · {data.base.slice(0, 10)}
      </div>
      {[
        [t('unfold.pickup.summary', 'Conversation'), data.notes.conversation],
        [t('unfold.pickup.decisions', 'Decisions'), data.notes.decisions],
        [t('unfold.pickup.tasks', 'Next steps'), data.notes.tasks]
      ].map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <h4 className="font-medium">{label}</h4>
              <p className="whitespace-pre-wrap break-words">{value}</p>
            </div>
          )
      )}
      <details>
        <summary className="cursor-pointer break-words">
          {t('unfold.pickup.files', 'Review changed files ({{total}})', {
            total: data.paths.length
          })}
        </summary>
        <pre className="max-h-56 overflow-auto scrollbar-sleek whitespace-pre-wrap break-all font-mono text-xs">
          {[data.staged, data.working, data.untracked].filter(Boolean).join('\n')}
        </pre>
      </details>
      <p className="text-muted-foreground">
        {t(
          'unfold.pickup.exclusions',
          'Restoring moves control here and creates a separate Git worktree. Terminals and running agents stay behind. No agent starts automatically.'
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={accept}>
          {t('unfold.pickup.accept', 'Restore and take over')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={cancel}>
          {t('unfold.pickup.later', 'Not now')}
        </Button>
      </div>
    </section>
  )
}
