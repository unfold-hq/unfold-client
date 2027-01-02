import { create } from 'zustand'
import {
  authorityKey,
  parseHostAuthorityKey,
  type HostAuthorityKey
} from '#shared/execution-host/host-authority'
import {
  nativeChatOpenedPullRequestKey,
  parseChangeRequestUrl
} from '#shared/native-chat/tools/native-chat-opened-pull-requests'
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
            urls.every((url) => typeof url === 'string' && parseChangeRequestUrl(url) !== null)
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
      seen.add(pr.url)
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

export function sessionReviewLinks(links: Record<string, string[]>, profile: string | null) {
  const requests = new Map<
    string,
    {
      key: string
      authority: HostAuthorityKey
      request: NonNullable<ReturnType<typeof parseChangeRequestUrl>>
    }
  >()
  for (const [session, urls] of Object.entries(links)) {
    let address: unknown
    try {
      address = JSON.parse(session)
    } catch {
      continue
    }
    if (!Array.isArray(address)) {
      continue
    }
    const [owner, host] = address
    const parsed = typeof host === 'string' ? parseHostAuthorityKey(host) : null
    if (owner !== profile || !parsed) {
      continue
    }
    const authority = authorityKey(parsed)
    for (const url of urls) {
      const request = parseChangeRequestUrl(url)
      if (request) {
        const key = sessionReviewLinkKey(authority, request)
        requests.set(key, { key, authority, request })
      }
    }
  }
  return [...requests.values()].toReversed()
}

export function sessionReviewLinkKey(
  authority: HostAuthorityKey,
  request: NonNullable<ReturnType<typeof parseChangeRequestUrl>>
) {
  return JSON.stringify([authority, nativeChatOpenedPullRequestKey(request)])
}
