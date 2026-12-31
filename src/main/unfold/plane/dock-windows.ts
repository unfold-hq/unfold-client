import type { Rectangle, WebContents } from 'electron'
import { PlaneWindow } from './plane-window'

const NEWS_FOLDS_MS = 420
/** The one that comes is on the screen before the one that goes leaves it, or the plane blinks. */
const TAKES_OVER_MS = 80

type Shown = 'none' | 'narrow' | 'wide'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The plane at its edge, in a narrow window that keeps nothing below it from being pressed. News gets a wide window
 * of its own, because a window that grows shows its old picture in the wrong place for a moment.
 */
export class DockWindows {
  private narrow: PlaneWindow | null = null
  private wide: PlaneWindow | null = null
  private wanted: Shown = 'none'

  constructor(private readonly placeOf: (wide: boolean) => Rectangle) {}

  get window(): Electron.BaseWindow | null {
    return [this.wide, this.narrow].find((one) => one?.window.isVisible())?.window ?? null
  }

  owns(sender: WebContents): boolean {
    return [this.wide, this.narrow].some((one) => one?.view.webContents === sender)
  }

  send(channel: string, value: unknown): void {
    this.narrow?.send(channel, value)
    this.wide?.send(channel, value)
  }

  show(news: boolean): void {
    const next = news ? 'wide' : 'narrow'
    this.narrow?.place(this.placeOf(false))
    this.wide?.place(this.placeOf(true))
    if (this.wanted === next) {
      return
    }
    this.wanted = next
    void (news ? this.unfold() : this.fold())
  }

  hide(): void {
    this.wanted = 'none'
    this.narrow?.hide()
    this.wide?.close()
  }

  close(): void {
    this.hide()
    this.narrow?.close()
  }

  private async unfold(): Promise<void> {
    this.wide ??= new PlaneWindow('news', this.placeOf(true), () => {
      this.wide = null
      this.lost('wide')
    })
    const { wide } = this
    if (!(await this.stands(wide, 'wide'))) {
      return
    }
    this.narrow?.hide()
    wide.send('plane:unfold', true)
  }

  private async fold(): Promise<void> {
    if (this.wide?.window.isVisible()) {
      this.wide.send('plane:unfold', false)
      await wait(NEWS_FOLDS_MS)
      if (this.wanted !== 'narrow') {
        return
      }
    }
    this.narrow ??= new PlaneWindow('dock', this.placeOf(false), () => {
      this.narrow = null
      this.lost('narrow')
    })
    if (await this.stands(this.narrow, 'narrow')) {
      this.wide?.close()
    }
  }

  /** Puts it on the screen, sliding in when nothing of the plane stood there. False when it is not wanted any more. */
  private async stands(one: PlaneWindow, as: Shown): Promise<boolean> {
    if (!(await one.whenReady()) || this.wanted !== as) {
      return false
    }
    const arrives = this.window === null
    one.show()
    if (arrives) {
      one.send('plane:arrive')
    }
    await wait(TAKES_OVER_MS)
    return this.wanted === as
  }

  private lost(shown: Shown): void {
    if (this.wanted === shown) {
      this.wanted = 'none'
    }
  }
}
