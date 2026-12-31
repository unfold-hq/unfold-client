import { useMemo } from 'react'

type Line = { text: string; old?: number; next?: number }
function diffRows(diff: string, split: boolean) {
  const rows: Line[][] = []
  let old = 0
  let next = 0
  let removed: Line[] = []
  let added: Line[] = []
  function flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      rows.push([removed[i] ?? { text: '' }, added[i] ?? { text: '' }])
    }
    removed = []
    added = []
  }
  for (const text of diff.split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text)
    if (hunk) {
      flush()
      old = Number(hunk[1])
      next = Number(hunk[2])
      rows.push([{ text }])
    } else if (text.startsWith('-')) {
      const line = { text, old: old++ }
      if (split) {
        removed.push(line)
      } else {
        rows.push([line])
      }
    } else if (text.startsWith('+')) {
      const line = { text, next: next++ }
      if (split) {
        added.push(line)
      } else {
        rows.push([line])
      }
    } else {
      flush()
      const context = text.startsWith(' ')
      const line = context ? { text, old: old++, next: next++ } : { text }
      rows.push(
        split && context
          ? [
              { text, old: line.old },
              { text, next: line.next }
            ]
          : [line]
      )
    }
  }
  flush()
  return rows
}
export function ReviewDiff({
  diff,
  split,
  onLine
}: {
  diff: string
  split: boolean
  onLine: (line: number) => void
}) {
  const rows = useMemo(() => diffRows(diff, split), [diff, split])
  return (
    <div className="scrollbar-sleek max-h-96 overflow-auto font-mono text-xs leading-5">
      {rows.map((row) => (
        <div key={JSON.stringify(row.map((l) => [l.old, l.next, l.text]))} className="flex">
          {row.map(({ text, old, next }, side) => (
            <div key={side === 0 ? 'base' : 'head'} className="flex min-w-0 flex-1 items-start">
              {(!split || side === 0) && (
                <span className="w-10 shrink-0 pr-2 text-right text-muted-foreground">{old}</span>
              )}
              {(!split || side === 1) &&
                (next ? (
                  <button
                    type="button"
                    className="w-10 shrink-0 pr-2 text-right text-muted-foreground hover:bg-accent hover:underline"
                    onClick={() => onLine(next)}
                  >
                    {next}
                  </button>
                ) : (
                  <span className="w-10 shrink-0" />
                ))}
              <span
                className={`flex-1 whitespace-pre-wrap break-all ${
                  text.startsWith('+')
                    ? 'text-[color:var(--git-decoration-added)]'
                    : text.startsWith('-')
                      ? 'text-[color:var(--git-decoration-deleted)]'
                      : ''
                }`}
              >
                {text}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
