import { randomUUID } from 'node:crypto'
import { BrowserWindow, dialog, type WebContents } from 'electron'
import { translateMain } from '../../i18n/main-i18n'
import { mainWindowWebContents, senderIs, windowOfSender } from '../../window/app-window-registry'
import { isFullTrustRendererSender } from './main-renderer-sender-trust'

/** Unfold's own app windows; webviews, guests and other windows never qualify. */
export function isOrcaAppWindowRenderer(sender: WebContents): boolean {
  if (sender.isDestroyed() || sender.getType() !== 'window') {
    return false
  }
  return windowOfSender(sender) !== null || isFullTrustRendererSender(sender)
}

/**
 * The main window owns the close guards and unsaved work, so it must prepare any restart itself:
 * a companion or secondary window's request is handed to it. 'restart' means main restarts now.
 */
export function routeAppRestartRequest(sender: WebContents): 'restart' | 'handed-to-main-window' {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized app restart request')
  }
  if (senderIs(sender, 'main')) {
    return 'restart'
  }
  const mainWindowRenderer = mainWindowWebContents()
  if (!mainWindowRenderer) {
    return 'restart'
  }
  mainWindowRenderer.send('app:restartRequested')
  return 'handed-to-main-window'
}

let confirmingRestart = false
const approvedRestarts = new WeakMap<WebContents, string>()

export function consumeRestartApproval(sender: WebContents, approval: unknown): boolean {
  if (typeof approval !== 'string' || approvedRestarts.get(sender) !== approval) {
    return false
  }
  return approvedRestarts.delete(sender)
}

export async function confirmAppRestart(sender: WebContents): Promise<string | false> {
  if (confirmingRestart || !isOrcaAppWindowRenderer(sender)) {
    return false
  }
  approvedRestarts.delete(sender)
  const parent = BrowserWindow.fromWebContents(sender)
  if (!parent || parent.isDestroyed()) {
    return false
  }
  confirmingRestart = true
  try {
    const { response } = await dialog.showMessageBox(parent, {
      type: 'warning',
      message: translateMain('appRestart.message', 'Restart Unfold?'),
      detail: translateMain(
        'appRestart.detail',
        'Restarting can interrupt running agents and terminals in all windows. Save your work first.'
      ),
      buttons: [
        translateMain('appRestart.cancel', 'Cancel'),
        translateMain('appRestart.restart', 'Restart Unfold')
      ],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    if (response !== 1 || parent.isDestroyed() || !isOrcaAppWindowRenderer(sender)) {
      return false
    }
    const approval = randomUUID()
    approvedRestarts.set(sender, approval)
    return approval
  } finally {
    confirmingRestart = false
  }
}
