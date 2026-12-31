import { app, BrowserWindow, screen, type Display, type Point, type WebContents } from 'electron'
import type {
  PlaneAction,
  PlanePresentation,
  PlaneSaid,
  PlaneShot,
  PlaneSpot
} from '#shared/unfold/plane'
import { PLANE_CARD } from '#shared/unfold/plane'
import { DockWindows } from './dock-windows'
import { cardBounds, dockBounds, spotAt } from './plane-places'
import { drawsSeeThrough, PlaneWindow } from './plane-window'
import { takePicture } from './screen-picture'

/** Going from one window of the app to another also blurs it for a moment. */
const AWAY_AFTER_MS = 350
/** What hides is still on the screen for a few frames, and must not be in the picture. */
const HIDDEN_AFTER_MS = 80
const LONGEST_FLIGHT_MS = 1_600

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const middleOf = ({ x, y, width, height }: Electron.Rectangle): Point => ({
  x: Math.round(x + width / 2),
  y: Math.round(y + height / 2)
})

/** A card somebody says something on. It hides while its ticket is made and comes back when that fails. */
type Card = {
  id: number
  window: PlaneWindow
  shot: PromiseWithResolvers<PlaneShot>
  at: Point
  display: Display
  height: number
  asking: boolean
}

/** The plane outside the app: it waits at an edge, is pulled onto something, and asks what is wrong there. */
export class Plane {
  private presentation: PlanePresentation | null = null
  private spot: PlaneSpot | null = null
  private readonly dock = new DockWindows((wide) => dockBounds(this.spot, this.dockDisplay(), wide))
  private sky: PlaneWindow | null = null
  private skyOn: Electron.Rectangle | null = null
  private ropeEnd: Point | null = null
  private readonly cards = new Map<number, Card>()
  private lastCard = 0
  private inFront = BrowserWindow.getFocusedWindow() !== null
  private busy = false
  private following = false
  private landed: (() => void) | null = null

  constructor(private readonly act: (action: PlaneAction) => void) {
    app.on('browser-window-focus', this.cameForward)
    app.on('browser-window-blur', this.wentAway)
    screen.on('display-added', this.arrange)
    screen.on('display-removed', this.arrange)
    screen.on('display-metrics-changed', this.arrange)
  }

  get current(): PlanePresentation | null {
    return this.presentation
  }

  get dockWindow(): Electron.BaseWindow | null {
    return this.dock.window
  }

  isDock(sender: WebContents): boolean {
    return this.dock.owns(sender)
  }

  isSky(sender: WebContents): boolean {
    return this.sky?.view.webContents === sender
  }

  cardOf(sender: WebContents): Card | null {
    return [...this.cards.values()].find(({ window }) => window.view.webContents === sender) ?? null
  }

  show(presentation: PlanePresentation): void {
    this.presentation = presentation
    this.spot ??= presentation.spot
    this.dock.send('plane:presentation', presentation)
    for (const { window } of this.cards.values()) {
      window.send('plane:presentation', presentation)
    }
    this.arrange()
  }

  close(): void {
    this.presentation = null
    this.stopFollowing()
    this.dock.close()
    this.sky?.close()
    for (const { window } of this.cards.values()) {
      window.close()
    }
  }

  pull(): void {
    if (this.busy || this.landed) {
      return
    }
    this.busy = true
    this.act({ kind: 'pulled' })
    this.openCard()
    if (drawsSeeThrough()) {
      this.openSky()
      this.dock.send('plane:away', true)
    }
    this.following = true
    void this.sky?.whenReady().then(() => {
      this.ropeEnd = null
      this.followPointer()
    })
  }

  letGo(): void {
    if (!this.following) {
      return
    }
    this.stopFollowing()
    const at = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(at)
    const spot = spotAt(at, display)
    if (!spot) {
      void this.ask(at, display, true)
      return
    }
    this.newestCard()?.window.close()
    this.spot = spot
    this.busy = false
    this.act({ kind: 'moved', spot })
    this.arrange()
  }

  /** Pressed where it waits: all of that screen goes along, because nothing was pointed at. */
  press(): void {
    if (this.busy || this.landed) {
      return
    }
    this.busy = true
    this.act({ kind: 'pulled' })
    this.openCard()
    void this.ask(
      middleOf(dockBounds(this.spot, this.dockDisplay(), false)),
      this.dockDisplay(),
      false
    )
  }

  /** The card measured itself, so it can be seen. */
  fit(card: Card, height: number): void {
    card.height = height
    this.placeCard(card)
    if (card.asking && !card.window.window.isVisible()) {
      card.window.showForWords()
    }
  }

  neverMind(card: Card): void {
    card.window.close()
  }

  say(card: Card, said: PlaneSaid, from: Point): void {
    const { x, y } = card.window.window.getBounds()
    card.asking = false
    card.window.hide()
    this.act({ kind: 'said', card: card.id, said })
    void this.fly({ x: x + from.x, y: y + from.y })
  }

  settle(id: number, problem: string): void {
    const card = this.cards.get(id)
    if (!card) {
      return
    }
    if (!problem) {
      card.window.close()
      return
    }
    card.asking = true
    card.window.send('plane:problem', problem)
    this.placeCard(card)
    // By now the person may be typing somewhere else.
    card.window.show()
  }

  hasLanded(): void {
    this.landed?.()
  }

  private readonly cameForward = (): void => {
    this.inFront = true
    this.arrange()
  }

  private readonly wentAway = (): void => {
    setTimeout(() => {
      this.inFront = BrowserWindow.getFocusedWindow() !== null
      this.arrange()
    }, AWAY_AFTER_MS)
  }

  private dockDisplay(): Display {
    return (
      screen.getAllDisplays().find(({ id }) => id === this.spot?.display) ??
      screen.getPrimaryDisplay()
    )
  }

  /** Puts the dock where it belongs now, or out of sight. While it is pulled it holds the pointer, so it stays. */
  private readonly arrange = (): void => {
    if (this.following) {
      return
    }
    if (this.presentation && !this.inFront && !this.busy) {
      this.dock.show(this.presentation.news !== null)
    } else {
      this.dock.hide()
    }
  }

  private stopFollowing(): void {
    this.following = false
    this.ropeEnd = null
    this.sky?.send('plane:rope', null)
    this.sky?.hide()
    this.dock.send('plane:away', false)
  }

  /** The dock's page calls it for every move, because it holds the pointer. */
  followPointer(): void {
    if (!this.following) {
      return
    }
    const pointer = screen.getCursorScreenPoint()
    // Moving a window makes the system report the pointer again, which would come back here without end.
    if (pointer.x === this.ropeEnd?.x && pointer.y === this.ropeEnd.y) {
      return
    }
    this.ropeEnd = pointer
    const { window } = this.dock
    if (!window) {
      this.stopFollowing()
      this.newestCard()?.window.close()
      this.busy = false
      return
    }
    if (!this.sky) {
      window.setBounds({
        ...dockBounds(this.spot, this.dockDisplay(), false),
        x: pointer.x - 30,
        y: pointer.y - 28
      })
      return
    }
    const { x, y } = this.skyOver(screen.getDisplayNearestPoint(pointer))
    const from = middleOf(dockBounds(this.spot, this.dockDisplay(), false))
    this.sky.send('plane:rope', {
      from: { x: from.x - x, y: from.y - y },
      to: { x: pointer.x - x, y: pointer.y - y }
    })
  }

  private openSky(): void {
    this.sky ??= this.newSky(this.dockDisplay())
    this.skyOver(this.dockDisplay())
    this.sky.show()
  }

  private newSky({ bounds }: Display): PlaneWindow {
    this.skyOn = bounds
    return new PlaneWindow('sky', bounds, () => (this.sky = null))
  }

  /** The sky covers one screen. Answers where it really stands, which the system decides. */
  private skyOver({ bounds }: Display): Point {
    const { skyOn } = this
    if (!skyOn || (['x', 'y', 'width', 'height'] as const).some((of) => skyOn[of] !== bounds[of])) {
      this.skyOn = bounds
      this.sky?.place(bounds)
    }
    return this.sky?.window.getBounds() ?? bounds
  }

  private openCard(): void {
    this.lastCard += 1
    const id = this.lastCard
    const display = this.dockDisplay()
    const { x, y } = display.workArea
    const window = new PlaneWindow('card', { x, y, width: PLANE_CARD.width, height: 10 }, () =>
      this.cardGone(id)
    )
    const shot = Promise.withResolvers<PlaneShot>()
    this.cards.set(id, { id, window, shot, at: { x, y }, display, height: 10, asking: false })
  }

  private cardGone(id: number): void {
    const asked = this.cards.get(id)?.asking ?? false
    this.cards.delete(id)
    if (asked) {
      this.busy = false
      this.arrange()
    }
  }

  private newestCard(): Card | undefined {
    return this.cards.get(this.lastCard)
  }

  private placeCard({ window, at, display, height }: Card): void {
    window.place(cardBounds(at, display, height, drawsSeeThrough() ? PLANE_CARD.room : 0))
  }

  private async ask(at: Point, display: Display, pointed: boolean): Promise<void> {
    const card = this.newestCard()
    if (!card) {
      this.busy = false
      this.arrange()
      return
    }
    Object.assign(card, { at, display, asking: true })
    this.dock.hide()
    await wait(HIDDEN_AFTER_MS)
    card.shot.resolve(await takePicture(pointed ? at : null, display))
  }

  /** From the card back to the edge, which stands there again before it lands. */
  private async fly(from: Point): Promise<void> {
    this.busy = false
    if (!drawsSeeThrough()) {
      this.arrange()
      return
    }
    const flight = Promise.withResolvers<void>()
    this.landed = flight.resolve
    this.arrange()
    this.dock.send('plane:away', true)
    const display = screen.getDisplayNearestPoint(from)
    const to = middleOf(dockBounds(this.spot, this.dockDisplay(), false))
    this.sky ??= this.newSky(display)
    const { sky } = this
    if (await sky.whenReady()) {
      const { x, y } = this.skyOver(display)
      sky.show()
      sky.send('plane:fly', {
        from: { x: from.x - x, y: from.y - y },
        to: { x: to.x - x, y: to.y - y }
      })
      await Promise.race([flight.promise, wait(LONGEST_FLIGHT_MS)])
      sky.hide()
    }
    this.dock.send('plane:away', false)
    this.landed = null
  }
}
