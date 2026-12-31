import { join } from 'node:path'
import { app, BaseWindow, WebContentsView, type Rectangle } from 'electron'
import type { PlaneRole } from '#shared/unfold/plane'
import { resolveMainBundleDir } from '../../worker-threads/worker-thread-entry-path'
import { isWindowlessLaunch } from '../../window/activation/foreground-activation-policy'
import { desktopRendererHtmlPath } from '../../window/desktop-bundle-paths'
import { installPrivilegedWindowNavigationPolicy } from '../../window/security/privileged-window-navigation'

const PAGE = 'plane-window.html'
const ALWAYS_COMPOSITED = /gnome|kde|cinnamon|budgie|pantheon|deepin|unity/i

/** Without a compositor, X11 paints what is see-through black, over the whole screen for the sky. */
export const drawsSeeThrough = (): boolean =>
  process.platform !== 'linux' || ALWAYS_COMPOSITED.test(process.env.XDG_CURRENT_DESKTOP ?? '')

/** One window of the plane: a small page over everything else, which is not an app window to main. */
export class PlaneWindow {
  readonly window: BaseWindow
  readonly view: WebContentsView
  private readonly ready: Promise<boolean>

  constructor(role: PlaneRole, bounds: Rectangle, gone: () => void) {
    const mac = process.platform === 'darwin'
    this.window = new BaseWindow({
      title: 'Unfold',
      ...bounds,
      show: false,
      frame: false,
      transparent: role !== 'card' || drawsSeeThrough(),
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      // Only the card takes words, so only the card may take the keyboard.
      focusable: role === 'card',
      acceptFirstMouse: true,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      // A panel takes the keyboard on macOS without bringing the whole app in front of what was pointed at.
      ...(mac ? { type: 'panel', hiddenInMissionControl: true } : {})
    })
    this.window.setAlwaysOnTop(true, role === 'sky' || role === 'card' ? 'pop-up-menu' : 'floating')
    if (mac) {
      this.window.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: role === 'sky' || role === 'card',
        skipTransformProcessType: true
      })
    } else if (process.platform === 'linux') {
      this.window.setVisibleOnAllWorkspaces(true)
    }
    if (role === 'sky') {
      this.window.setIgnoreMouseEvents(true)
    }
    this.view = new WebContentsView({
      webPreferences: {
        preload: join(resolveMainBundleDir(__dirname), 'plane-window-preload.js'),
        partition: 'unfold-plane',
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    this.view.setBackgroundColor('#00000000')
    this.window.contentView.addChildView(this.view)
    this.place(bounds)
    const contents = this.view.webContents
    installPrivilegedWindowNavigationPolicy(contents)
    contents.session.setPermissionRequestHandler((_contents, _permission, answer) => answer(false))
    contents.session.setPermissionCheckHandler(() => false)
    contents.on('render-process-gone', () => this.close())
    this.window.once('closed', () => {
      // Unlike a BrowserWindow, a BaseWindow leaves its page running.
      if (!contents.isDestroyed()) {
        contents.close()
      }
      gone()
    })
    const loading =
      !app.isPackaged && process.env.ELECTRON_RENDERER_URL
        ? contents.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${PAGE}#${role}`)
        : contents.loadFile(desktopRendererHtmlPath(PAGE), { hash: role })
    this.ready = loading.then(
      () => true,
      (error: unknown) => {
        console.warn(`[plane] the ${role} did not load`, error)
        this.close()
        return false
      }
    )
  }

  whenReady(): Promise<boolean> {
    return this.ready
  }

  send(channel: string, ...values: unknown[]): void {
    if (!this.view.webContents.isDestroyed()) {
      this.view.webContents.send(channel, ...values)
    }
  }

  place(bounds: Rectangle): void {
    if (this.window.isDestroyed()) {
      return
    }
    this.window.setBounds(bounds)
    this.view.setBounds({ x: 0, y: 0, width: bounds.width, height: bounds.height })
  }

  show(): void {
    if (!this.window.isDestroyed() && !isWindowlessLaunch()) {
      this.window.showInactive()
    }
  }

  /** For the card, which is there to be typed in. */
  showForWords(): void {
    if (!this.window.isDestroyed() && !isWindowlessLaunch()) {
      this.window.show()
      this.window.focus()
      this.view.webContents.focus()
    }
  }

  hide(): void {
    if (!this.window.isDestroyed()) {
      this.window.hide()
    }
  }

  close(): void {
    if (!this.window.isDestroyed()) {
      this.window.destroy()
    }
  }
}
