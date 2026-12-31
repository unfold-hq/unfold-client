import { getMacUpdateRunningInstances } from '../mac-install/macos-update-running-instances'
import { rm, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, dialog } from 'electron'
import { OWN_VERSION } from '#shared/own-release/own-version'
import { translateMain as t } from '../../i18n/main-i18n'
import { mainProcessState as state } from '../../startup/main-process-state'
import { hasAutomaticInstallBlockingWork } from '../lifecycle/automatic-install-blocking-work'
import { installedMacApp, publishedMacRelease, stageMacRelease } from './mac-release'
import { requestMacRestart } from './pending-mac-restart'

function blocked() {
  const runtime = state.core.runtime
  return (
    !runtime ||
    state.isServeMode ||
    state.isQuitting ||
    hasAutomaticInstallBlockingWork() ||
    runtime.parts.agents.paneAgentStatuses
      .list()
      .some((row) => !row.connectionId && row.state === 'working')
  )
}

export async function offerMacUpdate(manual: boolean, wanted: () => boolean) {
  const asset = await publishedMacRelease(OWN_VERSION)
  if (!asset) {
    return 'current'
  }
  if (!manual && !wanted()) {
    return 'later'
  }
  const stage = await stageMacRelease(
    asset,
    () => manual || (!blocked() && Boolean(BrowserWindow.getFocusedWindow()))
  )
  if (!stage) {
    return 'busy'
  }
  let pending = false
  try {
    const window = BrowserWindow.getFocusedWindow()
    if (!window) {
      return 'busy'
    }
    if (!manual && !wanted()) {
      return 'later'
    }
    if (blocked()) {
      if (manual) {
        await dialog.showMessageBox(window, {
          message: t(
            'ownRelease.wait',
            'The update is downloaded. Unfold will wait until local work can continue safely.'
          )
        })
      }
      return 'busy'
    }
    const { response } = await dialog.showMessageBox(window, {
      type: 'question',
      message: t('ownRelease.ready', 'Update Unfold to {{version}} now?', {
        version: asset.version
      }),
      detail: t(
        'ownRelease.reopen',
        'Unfold will close briefly and reopen automatically. Your background terminals will keep running.'
      ),
      buttons: [t('ownRelease.later', 'Later'), t('ownRelease.now', 'Update and reopen')],
      defaultId: 0,
      cancelId: 0
    })
    if (response !== 1 || (!manual && !wanted())) {
      return 'later'
    }
    if ((await getMacUpdateRunningInstances()).length || blocked()) {
      return 'busy'
    }
    pending = true
    requestMacRestart(
      async () => {
        const previous = join(stage.folder, 'Previous.app')
        if ((await stat(installedMacApp)).ino !== stage.inode) {
          throw new Error('Installation changed during update')
        }
        await rename(installedMacApp, previous)
        try {
          await rename(stage.bundle, installedMacApp)
        } catch (error) {
          await rename(previous, installedMacApp)
          throw error
        }
      },
      () => void rm(stage.folder, { recursive: true, force: true }).catch(console.warn)
    )
    return 'restarting'
  } finally {
    if (!pending) {
      await rm(stage.folder, { recursive: true, force: true })
    }
  }
}
