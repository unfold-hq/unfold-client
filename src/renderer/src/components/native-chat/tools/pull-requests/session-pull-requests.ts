import { create } from 'zustand'
import type { HostAuthorityKey } from '#shared/execution-host/host-authority'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import type { NativeChatTurnOpenedPullRequests } from '#shared/native-chat/tools/native-chat-opened-pull-requests'

export function sessionReviewKey(
  profile: string | null,
  authority: HostAuthorityKey,
  workspace: string,
  session: string
) {
  return JSON.stringify([profile, authority, workspace, session])
}

const storageKey = 'unfold.sessionPullRequests.v1'
function readLinks(): Record<string, string[]> {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (rows && typeof rows === 'object') {
      return Object.fromEntries(
        Object.entries(rows).filter(
          ([, urls]) =>
            Array.isArray(urls) &&
            urls.every(
              (url) => typeof url === 'string' && parseGitHubIssueOrPRLink(url)?.type === 'pr'
            )
        )
      )
    }
  } catch {
    return {}
  }
  return {}
}
export const useSessionReviews = create<{ links: Record<string, string[]> }>(() => ({
  links: readLinks()
}))

export function recordSessionReviews(
  key: string,
  turns: NativeChatTurnOpenedPullRequests['byTurn']
) {
  if (!turns.size) {
    return
  }
  const { links } = useSessionReviews.getState()
  const seen = new Set(links[key])
  const before = seen.size
  for (const list of turns.values()) {
    for (const pr of list) {
      if (pr.provider === 'github') {
        seen.add(pr.url)
      }
    }
  }
  if (seen.size === before) {
    return
  }
  const next = { ...links }
  delete next[key]
  next[key] = [...seen].slice(-50)
  const saved = Object.fromEntries(Object.entries(next).slice(-500))
  useSessionReviews.setState({ links: saved })
  saveLinks(saved)
}

function saveLinks(saved: Record<string, string[]>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}
