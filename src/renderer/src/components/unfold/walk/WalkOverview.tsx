import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { Button } from '@/components/ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { WorkChange } from '#shared/unfold/unfold-contract'
import { ChooseFolderButton } from '../project-sidebar/ChooseFolderButton'
import { useProjectSelection } from '../project-sidebar/project-selection'
import { AskedList } from './AskedList'
import { BeforeAfter } from './BeforeAfter'
import { FileTile } from './FileTile'
import { nameOf, type WalkStop } from './walk-stops'

/** The whole change at once: what it does, what the ticket asked, and every file from far away. */
export function WalkOverview({
  change,
  stops,
  seen,
  onOpen
}: {
  change: WorkChange
  stops: readonly WalkStop[]
  seen: readonly string[]
  onOpen: (stop: WalkStop) => void
}): React.JSX.Element {
  const [picture, setPicture] = useState('')
  const [large, setLarge] = useState(false)
  const { shown, asked } = change
  const pictures = shown && (shown.after || asked.some((one) => one.picture)) ? shown : null
  return (
    <div className="@container mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 pt-6 pb-4">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-balance wrap-anywhere text-foreground">
          {change.title}
        </h1>
        {change.change ? (
          <CommentMarkdownAsync
            content={change.change}
            className="max-w-(--chat-content-max-width) text-sm leading-relaxed text-chat-foreground"
          />
        ) : null}
        <NotDone text={change.notDone} />
      </div>
      <div
        className={cn(
          'grid items-start gap-x-6 gap-y-6',
          pictures && asked.length > 0 && !large && '@2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]'
        )}
      >
        {pictures ? (
          <BeforeAfter
            id={change.id}
            shown={pictures}
            picture={picture}
            large={large}
            onLarge={asked.length > 0 ? setLarge : undefined}
          />
        ) : null}
        {asked.length > 0 ? <Asked asked={asked} picture={picture} onPicture={setPicture} /> : null}
      </div>
      <Files change={change} stops={stops} seen={seen} onOpen={onOpen} />
    </div>
  )
}

function NotDone({ text }: { text: string }): React.JSX.Element | null {
  const t = useTranslate()
  return text ? (
    <p className="max-w-(--chat-content-max-width) text-sm wrap-anywhere text-status-warning-foreground">
      {t('unfold.walk.notDone', 'Not done: {{what}}', { what: text })}
    </p>
  ) : null
}

function Asked(props: Parameters<typeof AskedList>[0]): React.JSX.Element {
  const t = useTranslate()
  const tried = props.asked.filter(({ result }) => result !== '')
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <h2 className="flex items-baseline gap-2 px-2 text-[13px] font-medium text-foreground">
        {t('unfold.walk.asked', 'What the ticket asked')}
        {tried.length > 0 ? (
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {t('unfold.walk.askedShown', '{{shown}} of {{count}} seen working', {
              shown: tried.filter(({ result }) => result === 'shown').length,
              count: props.asked.length
            })}
          </span>
        ) : null}
      </h2>
      <AskedList {...props} />
    </section>
  )
}

function Files({
  change: { files, left, problem, project, pullRequest },
  stops,
  seen,
  onOpen
}: Parameters<typeof WalkOverview>[0]): React.JSX.Element | null {
  const t = useTranslate()
  const folderless = useProjectSelection(({ shown }) => (shown?.path ? undefined : shown?.unfold))
  const walked = files.filter(({ path }) => stops.some(({ file }) => file.path === path))
  const rest = files.filter((file) => !walked.includes(file))
  const added = files.reduce((sum, file) => sum + file.added, 0)
  const removed = files.reduce((sum, file) => sum + file.removed, 0)
  if (files.length === 0 && left === 0 && !problem) {
    return null
  }
  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <h2 className="flex items-baseline gap-2 text-[13px] font-medium text-foreground">
        {t('unfold.walk.changed', 'What changed')}
        {files.length > 0 ? (
          <span className="text-xs font-normal tabular-nums">
            {added ? <span className="text-chat-diff-added">+{added}</span> : null}{' '}
            {removed ? <span className="text-chat-diff-removed">−{removed}</span> : null}
          </span>
        ) : null}
      </h2>
      {problem ? (
        <div className="flex flex-col items-start gap-2 text-xs wrap-anywhere text-muted-foreground">
          {problem}
          {project === '' && folderless ? <ChooseFolderButton unfold={folderless} /> : null}
        </div>
      ) : null}
      <div className="grid gap-3 @md:grid-cols-2 @2xl:grid-cols-3">
        {walked.map(({ path }) => {
          const own = stops.filter(({ file }) => file.path === path)
          const [first] = own
          return (
            <FileTile
              key={path}
              stops={own}
              seen={own.every(({ id }) => seen.includes(id))}
              onOpen={() => first && onOpen(first)}
            />
          )
        })}
      </div>
      {rest.length > 0 ? (
        <p className="text-xs wrap-anywhere text-muted-foreground">
          {t('unfold.walk.also', 'Also changed: {{files}}', {
            files: rest
              .map(({ path, added: more, removed: less }) =>
                [nameOf(path), more ? `+${more}` : '', less ? `−${less}` : '']
                  .filter(Boolean)
                  .join(' ')
              )
              .join(', ')
          })}
        </p>
      ) : null}
      {left > 0 || problem ? (
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
          {left > 0
            ? t('unfold.walk.left', '{{count}} more places are too much to show here.', {
                count: left,
                defaultValue_one: '{{count}} more place is too much to show here.'
              })
            : null}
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
        </p>
      ) : null}
    </section>
  )
}
