import { create } from 'zustand'
export const useLeadSession = create<{
  host: { key: string; node: HTMLElement } | null
  visited: readonly string[]
}>(() => ({ host: null, visited: [] }))
export function mountLead(key: string, node: HTMLElement | null) {
  useLeadSession.setState(({ host, visited }) => ({
    host: node ? { key, node } : host?.key === key ? null : host,
    visited: node && !visited.includes(key) ? [...visited, key] : visited
  }))
}
