import { Menu, type WebContents } from 'electron'
import { z } from 'zod'
import { isLinuxWaylandSession } from '#shared/app-lifecycle/launch/linux-wayland-session'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import type { PlaneAction, PlanePresentation, PlaneShot } from '#shared/unfold/plane'
import { translateMain } from '../../i18n/main-i18n'
// upward-import-ok: only the type of what registers the handlers
import type { IpcHandleRegistrar } from '../../ipc/lazy-ipc-handle-group'
// upward-import-ok: the one check on which windows are the app's own
import { isFullTrustUIRenderer } from '../../ipc/ui'
import { safelyRevealWindow } from '../../window/activation/focus-existing-window'
import { mainWindowWebContents, windowOfSender } from '../../window/app-window-registry'
import { sendToSenderWindow } from '../../window/app-window-routing'
import { quitAttemptCoordinator } from '../../window/quit-attempt-coordinator'
import { Plane } from './plane'
import { askForPictures } from './screen-picture'

const LONGEST_WORDS = 20_000
/** Four megabytes of base64 hold the three a ticket takes. */
const LONGEST_PICTURE = 4 * 1024 * 1024

const pointSchema = lazyZodSchema(() => z.object({ x: z.number(), y: z.number() }))
const saidSchema = lazyZodSchema(() =>
  z
    .object({
      words: z.string().min(1).max(LONGEST_WORDS),
      picture: z.string().max(LONGEST_PICTURE).nullable(),
      start: z.boolean()
    })
    .strict()
)
const presentationSchema = lazyZodSchema(() =>
  z.custom<PlanePresentation>(
    (value) =>
      z
        .object({
          dark: z.boolean(),
          language: z.string(),
          spot: z
            .object({
              side: z.enum(['left', 'right']),
              down: z.number().min(0).max(1),
              display: z.number()
            })
            .nullable(),
          news: z.object({ key: z.string(), title: z.string(), text: z.string() }).nullable(),
          target: z.object({ project: z.string(), list: z.string(), canStart: z.boolean() }),
          words: z.record(z.string(), z.string())
        })
        .safeParse(value).success
  )
)

/** Wayland lets no app place its own window, keep it on top or read where the pointer is. */
const isSupported = (): boolean =>
  !isLinuxWaylandSession({ platform: process.platform, env: process.env })

export function registerPlaneHandlers(ipc: IpcHandleRegistrar): void {
  // Every full window of the app publishes; the plane lives as long as any of them does.
  const published = new Map<WebContents, PlanePresentation>()
  const watched = new WeakSet<WebContents>()
  const publisher = (): WebContents | null => {
    const main = mainWindowWebContents()
    return main && published.has(main) ? main : ([...published.keys()].at(-1) ?? null)
  }
  const act = (action: PlaneAction): void => {
    const target = publisher()
    if (target) {
      sendToSenderWindow(target, 'unfold:plane-action', action)
    }
  }
  const plane = new Plane(act)
  const reconcile = (): void => {
    const source = publisher()
    const presentation = source && published.get(source)
    if (presentation) {
      plane.show(presentation)
    } else {
      plane.close()
    }
  }
  const forget = (contents: WebContents): void => {
    if (published.delete(contents)) {
      reconcile()
    }
  }
  quitAttemptCoordinator.registerParticipant({ onQuitAttemptAborted: reconcile })

  ipc.handle('unfold:plane-supported', () => isSupported())
  ipc.handle('unfold:plane-present', ({ sender }, value: unknown): void => {
    if (!isFullTrustUIRenderer(sender) || !isSupported()) {
      return
    }
    if (value === null) {
      forget(sender)
      return
    }
    published.set(sender, presentationSchema.parse(value))
    if (!watched.has(sender)) {
      watched.add(sender)
      sender.once('destroyed', () => forget(sender))
      sender.on('render-process-gone', () => forget(sender))
      // A page that loads again presents again, when it still wants the plane.
      sender.on('did-navigate', () => forget(sender))
    }
    reconcile()
  })
  ipc.handle('unfold:plane-settle', ({ sender }, card: unknown, problem: unknown): void => {
    if (isFullTrustUIRenderer(sender)) {
      plane.settle(z.number().parse(card), z.string().parse(problem))
    }
  })
  ipc.handle('unfold:plane-forward', ({ sender }): void => {
    const app = isFullTrustUIRenderer(sender) ? windowOfSender(sender)?.window : undefined
    if (app) {
      safelyRevealWindow(app)
    }
  })

  ipc.handle('plane:presentation', ({ sender }) =>
    plane.isDock(sender) || plane.isSky(sender) || plane.cardOf(sender) ? plane.current : null
  )
  const fromDock = (channel: string, run: () => void): void =>
    ipc.handle(channel, ({ sender }): void => {
      if (plane.isDock(sender)) {
        run()
      }
    })
  fromDock('plane:pull', () => plane.pull())
  fromDock('plane:drag', () => plane.followPointer())
  fromDock('plane:let-go', () => plane.letGo())
  fromDock('plane:press', () => plane.press())
  fromDock('plane:menu', () => {
    const window = plane.dockWindow
    if (!window) {
      return
    }
    Menu.buildFromTemplate([
      {
        label: translateMain('native.pet.openOrca', 'Open Unfold'),
        click: () => {
          const target = publisher()
          const app = target && windowOfSender(target)?.window
          if (app) {
            safelyRevealWindow(app)
          }
        }
      },
      { type: 'separator' },
      {
        label: translateMain('native.plane.hide', 'Hide the plane'),
        click: () => act({ kind: 'hide' })
      }
    ]).popup({ window })
  })
  ipc.handle('plane:look', ({ sender }, key: unknown): void => {
    if (plane.isDock(sender)) {
      act({ kind: 'look', key: z.string().parse(key) })
    }
  })
  ipc.handle('plane:landed', ({ sender }): void => {
    if (plane.isSky(sender)) {
      plane.hasLanded()
    }
  })

  ipc.handle(
    'plane:shot',
    ({ sender }): Promise<PlaneShot> =>
      plane.cardOf(sender)?.shot.promise ?? Promise.resolve({ picture: null, blocked: false })
  )
  ipc.handle('plane:fit', ({ sender }, height: unknown): void => {
    const card = plane.cardOf(sender)
    if (card) {
      plane.fit(card, z.number().int().min(1).max(2_000).parse(height))
    }
  })
  ipc.handle('plane:choose', ({ sender }, what: unknown, id: unknown): void => {
    if (plane.cardOf(sender)) {
      act({ kind: z.enum(['project', 'list']).parse(what), id: z.string().parse(id) })
    }
  })
  ipc.handle('plane:say', ({ sender }, said: unknown, from: unknown): void => {
    const card = plane.cardOf(sender)
    if (card) {
      plane.say(card, saidSchema.parse(said), pointSchema.parse(from))
    }
  })
  ipc.handle('plane:allow-pictures', async ({ sender }): Promise<void> => {
    if (plane.cardOf(sender)) {
      await askForPictures()
    }
  })
  ipc.handle('plane:never-mind', ({ sender }): void => {
    const card = plane.cardOf(sender)
    if (card) {
      plane.neverMind(card)
    }
  })
}
