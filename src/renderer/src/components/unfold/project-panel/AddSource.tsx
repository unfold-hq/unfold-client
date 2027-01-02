import { errorMessage } from '#shared/errors/error-message'
import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import type { ProjectView } from '#shared/unfold/unfold-contract'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { updateSource, type LocalSource } from '@/lib/project-context/local-context'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'
export function validLink(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      /^https?:\/\/\S+$/i.test(value) &&
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

type AddSourceProps = {
  local: string
  shared?: ProjectView
  done: (message: string) => void
}

export function AddSource({ local, shared, done }: AddSourceProps): React.JSX.Element {
  const t = useTranslate()
  const [kind, setKind] = useState<LocalSource['kind']>('document')
  const [scope, setScope] = useState<'local' | 'shared' | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const text = kind === 'document' ? value : value.trim()
  const kinds = {
    document: t('unfold.context.document', 'Document'),
    link: t('unfold.context.link', 'Link'),
    instruction: t('unfold.context.instruction', 'Instruction')
  }
  const invalidLink = kind === 'link' && text && !validLink(text)
  async function save() {
    if (busy || !text || invalidLink || !scope) {
      return
    }
    setError('')
    if (scope === 'local') {
      if (updateSource(local, { kind, value: text })) {
        done(t('unfold.context.saved', 'Saved on this computer.'))
      } else {
        setError(t('unfold.context.failed', 'Could not update local context.'))
      }
      return
    }
    if (!shared || kind === 'document') {
      return
    }
    setBusy(true)
    try {
      await askUnfold('project-tell', { id: shared.id, text })
      await readAnswer('project', { id: shared.id }).catch(() => undefined)
      done(t('unfold.context.sharedSaved', 'Saved for project agents.'))
    } catch (reason) {
      setError(errorMessage(reason))
      setBusy(false)
    }
  }
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-md border border-border p-3">
      <div className="flex flex-wrap gap-1">
        {(['document', 'link', 'instruction'] as const).map((item) => (
          <Button
            key={item}
            size="xs"
            variant={kind === item ? 'secondary' : 'ghost'}
            aria-pressed={kind === item}
            onClick={() => {
              setKind(item)
              setValue('')
              setError('')
              setScope(null)
            }}
          >
            {kinds[item]}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="context-scope"
            disabled={!local}
            checked={scope === 'local'}
            onChange={() => {
              setScope('local')
              setError('')
              setValue('')
            }}
          />
          {t('unfold.context.local', 'On this computer')}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="context-scope"
            disabled={!shared}
            checked={scope === 'shared'}
            onChange={() => {
              setScope('shared')
              setError('')
              setValue('')
            }}
          />
          {shared
            ? t('unfold.context.shareWith', 'Share with {{project}}', { project: shared.name })
            : t('unfold.context.connect', 'Link an Unfold project to share')}
        </label>
      </div>
      {scope === 'shared' && shared && kind === 'document' ? (
        <>
          <p className="text-muted-foreground">
            {t(
              'unfold.context.sharedFiles',
              'In Files, choose “Add files on request”. If this option is missing, update Unfold before uploading. Other uploads go to every new Work Item.'
            )}
          </p>
          <Button
            variant="outline"
            size="xs"
            onClick={(event) => openAppHttpLink(`${shared.page}/settings`, { event })}
          >
            <ExternalLink />
            {t('unfold.context.openFiles', 'Open shared files')}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              void readAnswer('project', { id: shared.id }).then(
                () => done(''),
                (reason) => setError(errorMessage(reason))
              )
            }
          >
            {t('unfold.context.refresh', 'Refresh')}
          </Button>
        </>
      ) : scope ? (
        <>
          <p className="leading-relaxed text-muted-foreground">
            {scope === 'shared'
              ? t(
                  'unfold.context.broadcast',
                  'Current and future project agents receive this note automatically. Links are not fetched here.'
                )
              : kind === 'instruction'
                ? t(
                    'unfold.context.automatic',
                    'This text goes to the model with each regular message in local chats for this folder. Leave out secrets.'
                  )
                : t(
                    'unfold.context.reference',
                    'Only the reference is saved. Add it to a local chat draft when needed.'
                  )}
          </p>
          {kind === 'document' ? (
            <Input
              type="file"
              aria-label={kinds.document}
              onChange={(event) => {
                const file = event.target.files?.[0]
                const path = file && window.api.fs.getPathForFile?.(file)
                setValue(path ?? '')
                setError(
                  file && !path ? t('unfold.context.noPath', 'Choose a file on this computer.') : ''
                )
              }}
            />
          ) : kind === 'link' ? (
            <Input
              type="url"
              aria-label={kinds.link}
              value={value}
              maxLength={scope === 'shared' ? 500 : 4096}
              onChange={(event) => setValue(event.target.value)}
            />
          ) : (
            <Textarea
              aria-label={kinds.instruction}
              rows={4}
              maxLength={scope === 'shared' ? 500 : 4000}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
          {invalidLink ? (
            <p role="alert">
              {t('unfold.context.badUrl', 'Use an HTTP or HTTPS address without login details.')}
            </p>
          ) : null}
          <Button
            size="xs"
            disabled={!text || Boolean(invalidLink) || busy}
            onClick={() => void save()}
          >
            {scope === 'local'
              ? t('unfold.context.save', 'Save locally')
              : t('unfold.context.send', 'Share with project agents')}
          </Button>
        </>
      ) : null}
      {error && (
        <p role="alert" className="break-words text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}
