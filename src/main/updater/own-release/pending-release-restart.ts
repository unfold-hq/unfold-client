import { relaunchWithoutNoNewPrivs } from '../../startup/quit/relaunch-without-no-new-privs'
import { app } from 'electron'
let pending:
  | { install: () => Promise<Electron.RelaunchOptions | void>; cancel: () => void }
  | undefined

export function requestReleaseRestart(
  install: () => Promise<Electron.RelaunchOptions | void>,
  cancel: () => void
) {
  pending = { install, cancel }
  try {
    app.quit()
  } catch (error) {
    cancelReleaseRestart()
    throw error
  }
}

export function cancelReleaseRestart() {
  const current = pending
  pending = undefined
  current?.cancel()
}

export async function finishReleaseRestart() {
  const current = pending
  pending = undefined
  if (!current) {
    return
  }
  let options: Electron.RelaunchOptions | undefined
  try {
    options = (await current.install()) || undefined
  } catch (error) {
    console.error('[own-release] Could not replace Unfold', error)
  }
  try {
    if (!relaunchWithoutNoNewPrivs(options)) {
      throw new Error('Relaunch failed')
    }
  } catch (error) {
    console.error('[own-release] Could not reopen Unfold', error)
  }
}
