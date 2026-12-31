import { useState } from 'react'
import { GitBranch, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { GoesAlong } from './goes-along'

const FIRST = 3

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** The branch and the files that leave with the ticket, or that stay here. */
export function GoesAlongFiles({
  along,
  heading,
  stays,
  onStays
}: {
  along: GoesAlong
  heading: string
  stays: boolean
  onStays: (stays: boolean) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [all, setAll] = useState(false)
  const { files, branch, onBase } = along
  if (files.length === 0) {
    return null
  }
  const count = t('unfold.sheet.files', '{{count}} files', {
    count: files.length,
    defaultValue_one: '{{count}} file'
  })
  return (
    <section className="group/part flex flex-col gap-0.5">
      <div className="flex h-5 items-center justify-between">
        <h4 className="text-2xs font-medium text-muted-foreground">{heading}</h4>
        {stays ? null : (
          <span className="can-hover:opacity-0 can-hover:group-focus-within/part:opacity-100 can-hover:group-hover/part:opacity-100">
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('unfold.sheet.leaveFiles', 'Leave the files here')}
              title={t('unfold.sheet.leaveFiles', 'Leave the files here')}
              onClick={() => onStays(true)}
            >
              <X />
            </Button>
          </span>
        )}
      </div>
      {stays ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {t('unfold.sheet.filesStay', 'Stays here: {{files}}.', { files: count })}
          <Button variant="link" size="inlineText" onClick={() => onStays(false)}>
            {t('unfold.sheet.takeFiles', 'Take them along')}
          </Button>
        </p>
      ) : (
        <div className="flex items-start gap-1.5 text-xs leading-4.5">
          <GitBranch aria-hidden className="mt-[3px] size-3 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate" title={onBase ? undefined : branch}>
              {onBase ? t('unfold.sheet.ownBranch', 'A branch of its own') : branch}
              <span className="text-muted-foreground">{` · ${count}`}</span>
            </p>
            <p className="text-2xs text-muted-foreground wrap-anywhere">
              {(all ? files : files.slice(0, FIRST).map(nameOf)).join(', ')}
              {files.length > FIRST ? (
                <>
                  {' '}
                  <Button variant="link" size="inlineText" onClick={() => setAll(!all)}>
                    {all
                      ? t('unfold.sheet.fewer', 'Fewer')
                      : t('unfold.sheet.more', '{{count}} more', { count: files.length - FIRST })}
                  </Button>
                </>
              ) : null}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
