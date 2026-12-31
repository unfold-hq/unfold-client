import { useSyncExternalStore } from 'react'
import { getRepoIdFromWorktreeId } from '#shared/worktree/id'

export type LocalSource = { kind: 'instruction' | 'link' | 'document'; value: string }
const changed = 'unfold-local-context-changed'
const key = (repo: string) => `unfold-local-context-v1:${repo}`
function read(repo: string): string {
  try {
    return localStorage.getItem(key(repo)) ?? '[]'
  } catch {
    return ''
  }
}
function parse(raw: string): LocalSource[] | null {
  try {
    const rows: unknown = JSON.parse(raw)
    return Array.isArray(rows) &&
      rows.every(
        (item) =>
          item &&
          ['instruction', 'link', 'document'].includes(item.kind) &&
          typeof item.value === 'string'
      )
      ? rows
      : null
  } catch {
    return null
  }
}
function listen(update: () => void): () => void {
  window.addEventListener(changed, update)
  window.addEventListener('storage', update)
  return () => {
    window.removeEventListener(changed, update)
    window.removeEventListener('storage', update)
  }
}
export function useLocalSources(repo: string): LocalSource[] | null {
  return parse(useSyncExternalStore(listen, () => read(repo)))
}
export function updateSource(repo: string, source: LocalSource, remove = false): boolean {
  const rows = parse(read(repo))
  if (!rows || !repo) {
    return false
  }
  const rest = rows.filter((row) => row.kind !== source.kind || row.value !== source.value)
  try {
    localStorage.setItem(key(repo), JSON.stringify(remove ? rest : [...rest, source]))
    window.dispatchEvent(new Event(changed))
    return true
  } catch {
    return false
  }
}
export function withLocalInstructions(worktreeId: string | undefined, text: string): string {
  if (!worktreeId || !text.trim() || text.trimStart().startsWith('/')) {
    return text
  }
  const repo = getRepoIdFromWorktreeId(worktreeId)
  const instructions =
    repo &&
    parse(read(repo))
      ?.filter((item) => item.kind === 'instruction')
      .map((item) => item.value)
      .join('\n')
  const suffix = `\n\nProject instructions:\n${instructions}`
  return instructions && !text.endsWith(suffix) ? `${text}${suffix}` : text
}
