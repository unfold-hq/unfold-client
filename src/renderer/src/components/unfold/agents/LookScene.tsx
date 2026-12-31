import { FileText, SquareTerminal } from 'lucide-react'
import type { CSSProperties } from 'react'
import { cn } from '@/lib/class-names'
import type { LookScene as Scene } from '#shared/unfold/unfold-contract'
import '@/assets/unfold-agents.css'

const colorOf = (line: string): string =>
  line.startsWith('+')
    ? 'bg-chat-diff-added/10 text-chat-diff-added'
    : line.startsWith('-')
      ? 'bg-chat-diff-removed/10 text-chat-diff-removed'
      : 'text-muted-foreground'

const placeOf = (index: number): CSSProperties & Record<'--line', number> => ({ '--line': index })

/** What the agent has in front of it: the change it makes, or what its command prints. Every new one writes itself. */
export function LookScene({
  scene,
  className
}: {
  scene: Scene
  className?: string
}): React.JSX.Element {
  const Icon = scene.kind === 'change' ? FileText : SquareTerminal
  return (
    <figure
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-background',
        className
      )}
    >
      <figcaption className="flex h-7 shrink-0 items-center gap-1.5 px-2.5 text-2xs text-muted-foreground">
        <Icon className="size-3 shrink-0" />
        <span className="min-w-0 truncate font-mono">{scene.title}</span>
      </figcaption>
      <pre
        key={scene.id}
        className="flex min-h-0 flex-1 flex-col-reverse justify-end-safe overflow-hidden pb-2 font-mono text-[11.5px] leading-[1.65]"
      >
        <code className="block min-w-0">
          {scene.lines.map((line, index) => (
            <span
              key={`${index}${line}`}
              data-written-in=""
              style={placeOf(index)}
              className={cn(
                'block truncate px-2.5',
                scene.kind === 'change' ? colorOf(line) : 'text-muted-foreground',
                scene.tone === 'danger' && scene.kind === 'output' && 'text-destructive'
              )}
            >
              {line}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  )
}
