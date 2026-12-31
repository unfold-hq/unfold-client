import type { FolderFile } from '#shared/unfold/pointing'

/** How many lines came and went. */
export function LineCounts({ files }: { files: readonly FolderFile[] }): React.JSX.Element | null {
  const sum = (of: (file: FolderFile) => number | null): number =>
    files.reduce((total, file) => total + (of(file) ?? 0), 0)
  const added = sum((file) => file.added)
  const removed = sum((file) => file.removed)
  return added || removed ? (
    <span className="shrink-0 text-2xs tabular-nums">
      {added ? <span className="text-chat-diff-added">+{added}</span> : null}{' '}
      {removed ? <span className="text-chat-diff-removed">−{removed}</span> : null}
    </span>
  ) : null
}
