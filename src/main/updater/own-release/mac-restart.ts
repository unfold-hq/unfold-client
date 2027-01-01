import { getMacUpdateRunningInstances } from '../mac-install/macos-update-running-instances'
import { rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { BrowserWindow, dialog } from 'electron'
import { OWN_VERSION } from '#shared/own-release/own-version'
import { translateMain as t } from '../../i18n/main-i18n'
import { mainProcessState as state } from '../../startup/main-process-state'
import { hasAutomaticInstallBlockingWork } from '../lifecycle/automatic-install-blocking-work'
import {
  discardMacUpdateFiles,
  installedMacApp,
  publishedMacRelease,
  stageMacRelease
} from './mac-release'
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

async function askToRestart(
  window: BrowserWindow,
  version: string,
  busy: boolean,
  enabled: boolean
) {
  if (busy && !enabled) {
    await dialog.showMessageBox(window, {
      message: t(
        'ownRelease.checkLater',
        'The update is downloaded. Finish local work and close other copies of Unfold, then check again.'
      )
    })
    return false
  }
  const { response } = await dialog.showMessageBox(window, {
    type: 'question',
    message: busy
      ? t('ownRelease.wait', 'Update Unfold to {{version}} when local work finishes?', { version })
      : t('ownRelease.ready', 'Update Unfold to {{version}} now?', { version }),
    detail: busy
      ? t(
          'ownRelease.waitDetail',
          'Active work or another copy of Unfold is blocking the restart. Unfold will check every five minutes and reopen automatically when it is safe. Turn off update checks to cancel.'
        )
      : t(
          'ownRelease.reopen',
          'Unfold will close briefly and reopen automatically. Your background terminals will keep running.'
        ),
    buttons: [
      t('ownRelease.later', 'Later'),
      busy ? t('ownRelease.whenIdle', 'Update when idle') : t('ownRelease.now', 'Update and reopen')
    ],
    defaultId: 0,
    cancelId: 0
  })
  return response === 1
}

async function restartBlocked() {
  return (await getMacUpdateRunningInstances()).length > 0 || blocked()
}

export async function offerMacUpdate(
  manual: () => boolean,
  wanted: () => boolean,
  plan: { approvedHash?: string }
) {
  const asset = await publishedMacRelease(OWN_VERSION)
  if (!asset || asset.hash !== plan.approvedHash || !wanted()) {
    plan.approvedHash = undefined
  }
  if (!asset) {
    return 'current'
  }
  if (!manual() && !wanted()) {
    return 'later'
  }
  const approved = () => plan.approvedHash === asset.hash && wanted()
  const stage = await stageMacRelease(
    asset,
    () => manual() || (approved() ? !blocked() : Boolean(BrowserWindow.getFocusedWindow()))
  )
  if (!stage) {
    return 'busy'
  }
  let pending = false
  try {
    let restartNow = false
    if (manual() || !approved()) {
      const busy = await restartBlocked()
      const window = BrowserWindow.getFocusedWindow()
      if (!window) {
        return 'busy'
      }
      if (!manual() && !wanted()) {
        return 'later'
      }
      plan.approvedHash = undefined
      if (!(await askToRestart(window, asset.version, busy, wanted()))) {
        return 'later'
      }
      if (busy && wanted()) {
        plan.approvedHash = asset.hash
      }
      restartNow = !busy
    }
    if (await restartBlocked()) {
      return 'busy'
    }
    if (!approved() && !(restartNow && (manual() || wanted()))) {
      return 'later'
    }
    plan.approvedHash = undefined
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
      () => void discardMacUpdateFiles(stage.folder)
    )
    return 'restarting'
  } finally {
    if (!pending) {
      await discardMacUpdateFiles(stage.folder)
    }
  }
}
