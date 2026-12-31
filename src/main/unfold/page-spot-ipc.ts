import type { WebContents } from 'electron'
import { setTimeout as wait } from 'node:timers/promises'
import { z } from 'zod'
import { withTimeout } from '#shared/concurrency/promise-timeout-fallback'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { SeenSpot } from '#shared/unfold/pointing'
import { getLoadedBrowserHub } from '../browser/hub/browser-hub-loader'
// upward-import-ok: the check every handler of a page starts with
import { isTrustedBrowserRenderer } from '../ipc/browser/browser-renderer-trust'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { FOLLOW_SPOT, MARK_SPOT } from './page-spot-script'

// Clear of the worlds the app already uses, which end at 1214.
const SPOT_WORLD_ID = 1_215
const ANSWER_WITHIN_MS = 3_000
const FOLLOW_MS = 1_500
/** A dev server puts a change on the page by itself, or it doesn't. */
const ONTO_PAGE_WITHIN_MS = 1_500
const LOOK_EVERY_MS = 150
const LOADED_WITHIN_MS = 10_000

const spotSchema = lazyZodSchema(() =>
  z.object({
    browserPageId: z.string().min(1).max(256),
    selector: z.string().min(1).max(4_096)
  })
)
const indexSchema = lazyZodSchema(() => z.number().int().min(0).max(100_000))
const placeSchema = lazyZodSchema(() =>
  z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    viewportWidth: z.number()
  })
)
const markSchema = lazyZodSchema(() =>
  spotSchema.extend({
    at: z.union([
      z.object({ index: indexSchema }),
      z.object({ near: z.object({ x: z.number(), y: z.number() }) })
    ]),
    look: z.enum(['busy', 'changed', 'none'])
  })
)
const followSchema = lazyZodSchema(() =>
  spotSchema.extend({ index: indexSchema, from: placeSchema.nullable() })
)
const showSchema = lazyZodSchema(() => spotSchema.extend({ index: indexSchema, was: z.string() }))
const seenSchema = lazyZodSchema(() =>
  z.object({ index: indexSchema, state: z.string() }).nullable()
)

function pageOf(sender: WebContents, browserPageId: string): WebContents | null {
  // A page to point at is open, so what holds the pages has loaded.
  const pages = isTrustedBrowserRenderer(sender) ? getLoadedBrowserHub()?.browserManager : null
  return pages?.getAuthorizedGuest(browserPageId, sender.id) ?? null
}

async function ask(page: WebContents, script: string, args: object): Promise<unknown> {
  if (page.isDestroyed()) {
    return null
  }
  const code = `${script}(${JSON.stringify(args)})`
  return withTimeout(
    page.executeJavaScriptInIsolatedWorld(SPOT_WORLD_ID, [{ code }]).catch(() => null),
    ANSWER_WITHIN_MS,
    null
  )
}

const mark = async (page: WebContents, args: object): Promise<SeenSpot | null> =>
  seenSchema.parse(await ask(page, MARK_SPOT, args))

const LOCAL_HOST = /^(?:localhost|.+\.localhost|127(?:\.\d+){3}|\[::1\]|0\.0\.0\.0)$/

/** Loading it again asks nobody else for anything. */
function isFromHere(address: string): boolean {
  const { protocol, hostname } = URL.parse(address) ?? {}
  return protocol === 'file:' || LOCAL_HOST.test(hostname ?? '')
}

function loadAgain(page: WebContents): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>()
  page.once('did-stop-loading', resolve)
  page.reloadIgnoringCache()
  return withTimeout(promise, LOADED_WITHIN_MS, undefined)
}

/** Null while the element looks and reads as it did. */
async function changedSpot(
  page: WebContents,
  spot: { selector: string; at: { index: number } },
  was: string
): Promise<SeenSpot | null> {
  for (let left = ONTO_PAGE_WITHIN_MS; left > 0; left -= LOOK_EVERY_MS) {
    const seen = await mark(page, { ...spot, look: 'busy' })
    if (seen && seen.state !== was) {
      return seen
    }
    await wait(LOOK_EVERY_MS)
  }
  return null
}

async function showChange(
  page: WebContents,
  { selector, index, was }: z.infer<typeof showSchema>
): Promise<SeenSpot | null> {
  const spot = { selector, at: { index } }
  if (!(await changedSpot(page, spot, was)) && isFromHere(page.getURL())) {
    await loadAgain(page)
    await changedSpot(page, spot, was)
  }
  return mark(page, { ...spot, look: 'changed' })
}

export function registerPageSpotHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('unfold:mark-spot', async (event, args: unknown) => {
    const { browserPageId, ...spot } = markSchema.parse(args)
    const page = pageOf(event.sender, browserPageId)
    return page && mark(page, spot)
  })
  ipc.handle('unfold:follow-spot', async (event, args: unknown) => {
    const { browserPageId, ...spot } = followSchema.parse(args)
    const page = pageOf(event.sender, browserPageId)
    return page
      ? placeSchema.nullable().parse(await ask(page, FOLLOW_SPOT, { ...spot, longest: FOLLOW_MS }))
      : null
  })
  ipc.handle('unfold:show-change', async (event, args: unknown) => {
    const spot = showSchema.parse(args)
    const page = pageOf(event.sender, spot.browserPageId)
    return page && showChange(page, spot)
  })
}
