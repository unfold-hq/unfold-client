import type { ReactNode } from 'react'
import { CommentMarkdownAsync } from '@/components/comment-markdown/comment-markdown-lazy'
import { NativeChatUserBubble } from '@/components/native-chat/messages/rows/NativeChatUserBubble'
import { cn } from '@/lib/class-names'
import type { LookLine } from '#shared/unfold/unfold-contract'

/** What an agent did, said and was told, oldest first. */
export function LookLines({
  lines,
  compact = false
}: {
  lines: readonly LookLine[]
  /** Beside the middle, where the words are smaller. */
  compact?: boolean
}): React.JSX.Element {
  return (
    <ol className={cn('flex flex-col', compact ? 'gap-2 text-xs' : 'gap-3 text-sm')}>
      {lines.map((line, index) => (
        <li
          key={line.id}
          className={cn(
            'flex min-w-0 flex-col motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1',
            line.kind === 'did' && lines[index - 1]?.kind === 'did' && (compact ? '-mt-1' : '-mt-2')
          )}
        >
          <Line line={line} compact={compact} />
        </li>
      ))}
    </ol>
  )
}

function Line({ line, compact }: { line: LookLine; compact: boolean }): ReactNode {
  if (line.kind === 'told') {
    return (
      <span className="flex min-w-0 flex-col items-end gap-1">
        {line.by ? <span className="text-2xs text-muted-foreground">{line.by}</span> : null}
        <NativeChatUserBubble
          className={cn(
            'wrap-anywhere whitespace-pre-line',
            compact && 'rounded-lg px-2.5 py-1.5 text-xs',
            line.running && 'opacity-60'
          )}
        >
          {line.text}
        </NativeChatUserBubble>
      </span>
    )
  }
  if (line.kind === 'said') {
    return (
      <CommentMarkdownAsync
        content={line.text}
        className={cn('text-chat-foreground', compact ? 'text-xs' : 'text-sm leading-relaxed')}
      />
    )
  }
  return <DidLine line={line} compact={compact} />
}

function DidLine({ line, compact }: { line: LookLine; compact: boolean }): React.JSX.Element {
  return (
    <span
      className={cn(
        'flex min-w-0 items-baseline gap-1.5 text-chat-foreground-faint',
        line.tone === 'danger' && 'text-destructive'
      )}
    >
      <span
        className={cn(
          'min-w-0 truncate',
          line.running && 'shimmer shimmer-steps-30 motion-reduce:animate-none'
        )}
      >
        {line.did ? <span>{line.did} </span> : null}
        <span className={cn(line.did && 'text-chat-foreground')}>{line.text}</span>
      </span>
      {line.lines && !compact ? (
        <span className="shrink-0 text-xs tabular-nums">
          <span className="text-chat-diff-added">+{line.lines.added}</span>{' '}
          <span className="text-chat-diff-removed">−{line.lines.removed}</span>
        </span>
      ) : null}
    </span>
  )
}
