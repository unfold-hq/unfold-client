import { useEffect, useMemo, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { normalizeVisibleTaskProviders } from '#shared/work-items/task-providers'
import { parseChangeRequestUrl } from '#shared/native-chat/tools/native-chat-opened-pull-requests'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { githubPreviewRepoAuthorityKey } from '../native-chat/links/previews/native-chat-github-route-repo'
import { readSessionReview } from '../native-chat/tools/pull-requests/session-review-detail'
import {
  sessionReviewLinkKey,
  sessionReviewLinks,
  useSessionReviews
} from '../native-chat/tools/pull-requests/session-pull-requests'
import { keyOf, useReviews, type Review } from '../review-context/review-tabs'
import { readReviews, reviewSources } from './review-sources'

type SessionLink = ReturnType<typeof sessionReviewLinks>[number]
export type InboxEntry =
  | {
      key: string
      provider: 'github' | 'gitlab'
      item: Review['item']
      review: Review
      request: null
    }
  | (SessionLink & { provider: 'github' | 'gitlab'; item: Review['item'] | null; review: null })

function inboxEntries(
  reviews: Review[],
  links: SessionLink[],
  details: Map<string, Review['item'] | null>
) {
  const listedLinks = new Set<string>()
  const entries: InboxEntry[] = reviews.map((review) => {
    const { item, repo } = review
    const request = parseChangeRequestUrl(item.url)
    const authority = githubPreviewRepoAuthorityKey(repo)
    if (authority && request) {
      listedLinks.add(sessionReviewLinkKey(authority, request))
    }
    return {
      key: keyOf(review),
      provider: item.type === 'mr' ? 'gitlab' : 'github',
      item,
      review,
      request: null
    }
  })
  for (const link of links) {
    if (!listedLinks.has(link.key)) {
      entries.push({
        ...link,
        provider: link.request.provider,
        item: details.get(link.key) ?? null,
        review: null
      })
    }
  }
  return entries.sort((a, b) => (b.item?.updatedAt ?? '').localeCompare(a.item?.updatedAt ?? ''))
}

export function useReviewInbox(active: boolean) {
  const repos = useAppStoreKey('repos')
  const profile = useAppStoreKey('activeOrcaProfileId')
  const providers = useAppStoreKey('settings', (settings) => settings?.visibleTaskProviders)
  const includeChats = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatOpenedPullRequests !== false
  )
  const links = useSessionReviews((state) => state.links)
  const sources = useMemo(
    () => reviewSources(repos, normalizeVisibleTaskProviders(providers)),
    [repos, providers]
  )
  const sessionLinks = useMemo(
    () => (includeChats ? sessionReviewLinks(links, profile) : []),
    [includeChats, links, profile]
  )
  const scope = useMemo(() => ({ profile, sources }), [profile, sources])
  const revision = useReviews((state) => state.revision)
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState<{
    scope: typeof scope
    reviews: Review[]
    errors: string[]
    details: Map<string, Review['item'] | null>
    busy: boolean
  } | null>(null)

  useEffect(() => {
    if (!active) {
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    let running = false
    let forceRefresh = tick > 0 || revision > 0
    const run = async () => {
      if (running) {
        return
      }
      running = true
      const refreshLinks = forceRefresh
      forceRefresh = false
      setResult((previous) =>
        previous?.scope === scope
          ? { ...previous, busy: true }
          : { scope, busy: true, reviews: [], errors: [], details: new Map() }
      )

      const rows = new Map<string, Review>()
      const covered = new Set<string>()
      const errors = new Set<string>()
      const sourceQueue = [...sources]
      const linkQueue = [...sessionLinks]
      async function readSources() {
        for (
          let source = sourceQueue.shift();
          source && !signal.aborted;
          source = sourceQueue.shift()
        ) {
          try {
            for (const review of await readReviews(source, signal)) {
              rows.set(keyOf(review), review)
              const request = parseChangeRequestUrl(review.item.url)
              const authority = githubPreviewRepoAuthorityKey(review.repo)
              if (authority && request) {
                covered.add(sessionReviewLinkKey(authority, request))
              }
            }
          } catch {
            errors.add(`${source.repo.displayName} · ${source.provider}`)
          }
        }
      }
      await Promise.all([readSources(), readSources()])
      if (signal.aborted) {
        return
      }
      setResult((previous) =>
        previous?.scope === scope
          ? { ...previous, reviews: [...rows.values()], errors: [...errors] }
          : previous
      )
      async function readLinks() {
        for (let link = linkQueue.shift(); link && !signal.aborted; link = linkQueue.shift()) {
          if (covered.has(link.key)) {
            continue
          }
          const key = link.key
          const item = await readSessionReview(link.request, link.authority, refreshLinks).catch(
            () => null
          )
          if (!signal.aborted) {
            setResult((previous) =>
              previous?.scope === scope
                ? { ...previous, details: new Map(previous.details).set(key, item) }
                : previous
            )
          }
        }
      }
      await Promise.all([readLinks(), readLinks()])
      if (!signal.aborted) {
        setResult((previous) =>
          previous?.scope === scope ? { ...previous, busy: false } : previous
        )
      }
      running = false
    }
    const dispose = installWindowVisibilityInterval({
      run: () => void run(),
      intervalMs: 60_000,
      slowWhileUnfocused: true
    })
    return () => {
      controller.abort()
      dispose()
    }
  }, [active, revision, scope, sessionLinks, sources, tick])

  const data = result?.scope === scope ? result : null
  const entries = useMemo(
    () => inboxEntries(data?.reviews ?? [], sessionLinks, data?.details ?? new Map()),
    [data?.reviews, data?.details, sessionLinks]
  )
  return {
    entries,
    errors: data?.errors ?? [],
    busy: data?.busy ?? sources.length + sessionLinks.length > 0,
    refresh: () => setTick((value) => value + 1)
  }
}
