import { app } from 'electron'
let pending: { install: () => Promise<void>; cancel: () => void } | undefined

export function requestMacRestart(install: () => Promise<void>, cancel: () => void) {
  pending = { install, cancel }
  try {
    app.quit()
  } catch (error) {
    cancelMacRestart()
    throw error
  }
}

export function cancelMacRestart() {
  const current = pending
  pending = undefined
  current?.cancel()
}

export async function finishMacRestart() {
  const current = pending
  pending = undefined
  if (!current) {
    return
  }
  try {
    await current.install()
  } catch (error) {
    console.error('[own-release] Could not replace Unfold', error)
  }
  try {
    app.relaunch()
  } catch (error) {
    console.error('[own-release] Could not reopen Unfold', error)
  }
}
