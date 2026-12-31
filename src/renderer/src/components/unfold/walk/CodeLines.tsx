import { useMemo } from 'react'
import { getFiletypeFromFileName } from '@pierre/diffs'
import { useElementSize } from '@/hooks/use-element-size'
import type { SyntaxLine } from '@/lib/syntax-highlighting/incremental-syntax-tokenizer'
import { useHighlightedSyntax } from '@/lib/syntax-highlighting/use-highlighted-syntax'
import { cn } from '@/lib/class-names'
import type { ChangeLine, ChangePlace } from '#shared/unfold/unfold-contract'
import { markedLines, type MarkedLine, type MarkedPart } from './walk-stops'

const LARGEST_PX = 17
const SMALLEST_PX = 12
const CROWDED_PX = 13.5
const CROWDED_LINES = 22
const CHARACTER_EM = 0.602
const SIDES_PX = 56

const ROW: Record<ChangeLine['kind'], string> = {
  was: 'bg-(--diff-removed-background)',
  is: 'bg-(--diff-added-background)',
  around: 'opacity-60'
}
const MARK: Record<ChangeLine['kind'], string> = {
  was: 'rounded-xs bg-(--diff-removed-gutter)',
  is: 'rounded-xs bg-(--diff-added-gutter)',
  around: ''
}
const SIGN: Record<ChangeLine['kind'], string> = { was: '−', is: '+', around: '' }

/** As large as the longest line allows, so that two changed lines fill the view and forty still fit. */
function sizeFor(lines: readonly ChangeLine[], width: number): number {
  const longest = Math.max(24, ...lines.map(({ text }) => text.length))
  const roomy = (width - SIDES_PX) / (longest * CHARACTER_EM)
  return Math.max(
    SMALLEST_PX,
    Math.min(lines.length > CROWDED_LINES ? CROWDED_PX : LARGEST_PX, roomy)
  )
}

type Piece = { text: string; marked: boolean; color: string | undefined }

/** Cuts a line where its colour or its mark changes. */
function pieces(parts: readonly MarkedPart[], tokens: SyntaxLine['tokens'] | undefined): Piece[] {
  if (
    !tokens ||
    tokens.map(({ content }) => content).join('') !== parts.map(({ text }) => text).join('')
  ) {
    return parts.map((part) => ({ ...part, color: undefined }))
  }
  const cut: Piece[] = []
  let token = 0
  let used = 0
  for (const { text, marked } of parts) {
    let left = text
    while (left) {
      const { content = left, color } = tokens[token] ?? {}
      const piece = left.slice(0, content.length - used)
      cut.push({ text: piece, marked, color })
      left = left.slice(piece.length)
      used += piece.length
      if (used >= content.length) {
        token += 1
        used = 0
      }
    }
  }
  return cut
}

/** The changed lines of one place, in the colours of its language, with the words marked that changed. */
export function CodeLines({
  places,
  path,
  picked,
  onPick
}: {
  places: readonly ChangePlace[]
  path: string
  /** The key of the line the person talks about. */
  picked: string
  onPick: (key: string) => void
}): React.JSX.Element {
  const { ref, size } = useElementSize<HTMLDivElement>()
  const language = getFiletypeFromFileName(path)
  const fontSize = sizeFor(
    places.flatMap(({ lines }) => lines),
    size?.width ?? 640
  )
  return (
    <div
      ref={ref}
      style={{ fontSize: `${fontSize}px` }}
      className="flex w-full min-w-0 flex-col gap-3 font-mono leading-[1.75] text-foreground"
    >
      {places.map((place) => (
        <PlaceLines
          key={place.id}
          place={place}
          language={language}
          picked={picked}
          onPick={onPick}
        />
      ))}
    </div>
  )
}

function PlaceLines({
  place,
  language,
  picked,
  onPick
}: {
  place: ChangePlace
  language: string
  picked: string
  onPick: (key: string) => void
}): React.JSX.Element {
  const lines = useMemo(() => markedLines(place), [place])
  const was = useMemo(() => lines.filter(({ kind }) => kind !== 'is'), [lines])
  const is = useMemo(() => lines.filter(({ kind }) => kind !== 'was'), [lines])
  const before = useHighlightedSyntax(was.map(({ text }) => text).join('\n'), language)
  const after = useHighlightedSyntax(is.map(({ text }) => text).join('\n'), language)
  const tokensOf = (one: MarkedLine): SyntaxLine['tokens'] | undefined =>
    one.kind === 'was'
      ? before?.lines[was.indexOf(one)]?.tokens
      : after?.lines[is.indexOf(one)]?.tokens
  return (
    <pre className="min-w-0 overflow-hidden whitespace-pre-wrap">
      <code className="block min-w-0">
        {lines.map((one) => (
          // A press picks a line; the arrow keys do the same from the field.
          <span
            key={one.key}
            data-walk-line={one.key === picked ? 'picked' : ''}
            onClick={() => {
              if (window.getSelection()?.isCollapsed ?? true) {
                onPick(one.key === picked ? '' : one.key)
              }
            }}
            className={cn('flex min-w-0 cursor-pointer px-4', ROW[one.kind])}
          >
            <span
              aria-hidden="true"
              className={cn(
                'w-6 shrink-0 select-none',
                one.kind === 'was' ? 'text-chat-diff-removed' : 'text-chat-diff-added'
              )}
            >
              {SIGN[one.kind]}
            </span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              {one.text
                ? pieces(one.parts, tokensOf(one)).map((piece, at) => (
                    <span
                      key={at}
                      style={piece.color ? { color: piece.color } : undefined}
                      className={piece.marked ? MARK[one.kind] : undefined}
                    >
                      {piece.text}
                    </span>
                  ))
                : ' '}
            </span>
          </span>
        ))}
      </code>
    </pre>
  )
}
