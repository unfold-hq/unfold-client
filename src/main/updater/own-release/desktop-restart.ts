import { getMacUpdateRunningInstances } from '../mac-install/macos-update-running-instances'
import { mkdir, rename, stat, readdir } from 'node:fs/promises'
import { prepareAppImage, isQuiet } from './idle-install'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, dialog, powerMonitor, shell } from 'electron'
import { OWN_VERSION } from '#shared/own-release/own-version'
import { translateMain as t } from '../../i18n/main-i18n'
import { mainProcessState as state } from '../../startup/main-process-state'
import { hasAutomaticInstallBlockingWork } from '../lifecycle/automatic-install-blocking-work'
import { resolveWindowsUpdateInstallDirectory } from '../lifecycle/windows-update-install-directory'
import {
  isLegacyAppImageRuntimeIdentity,
  readLinuxPackageType
} from '../linux-package/linux-update-package-type'
import {
  cacheDownload,
  discardUpdateFiles,
  installedMacApp,
  publishedRelease,
  stageMacRelease,
  type Target,
  type Asset
} from './desktop-release'
import { requestReleaseRestart } from './pending-release-restart'

async function installation(): Promise<Target | undefined> {
  if (
    process.platform === 'darwin' &&
    process.arch === 'arm64' &&
    process.execPath === join(installedMacApp, 'Contents/MacOS/Unfold')
  ) {
    return 'mac-arm64.zip'
  }
  if (process.arch !== 'x64') {
    return
  }
  if (process.platform === 'win32') {
    const files = await readdir(dirname(process.execPath))
    if (files.some((name) => /^Uninstall Unfold( Desktop)?\.exe$/i.test(name))) {
      return 'windows.exe'
    }
  }
  if (process.platform === 'linux') {
    if (
      isLegacyAppImageRuntimeIdentity({
        appImagePath: process.env.APPIMAGE,
        appDirPath: process.env.APPDIR,
        execPath: process.execPath,
        resourcesPath: process.resourcesPath
      })
    ) {
      return 'linux.AppImage'
    }
    const type = await readLinuxPackageType()
    if (type === 'deb' || type === 'rpm') {
      return type === 'deb' ? 'linux.deb' : 'linux.rpm'
    }
  }
  return undefined
}

function blocked(automatic: boolean) {
  const runtime = state.core.runtime
  return (
    !runtime ||
    state.isServeMode ||
    state.isQuitting ||
    hasAutomaticInstallBlockingWork() ||
    (automatic
      ? !isQuiet(
          runtime.parts.agents.paneAgentStatuses.list(),
          powerMonitor.getSystemIdleTime(),
          BrowserWindow.getAllWindows().some((w) => w.isModal())
        )
      : runtime.parts.agents.paneAgentStatuses
          .list()
          .some((row) => !row.connectionId && row.state === 'working'))
  )
}

async function prepare(asset: Asset, target: Target, canRestart: () => boolean) {
  if (target === 'mac-arm64.zip') {
    const stage = await stageMacRelease(asset, canRestart)
    if (!stage) {
      return
    }
    return {
      cancel: () => void discardUpdateFiles(stage.folder),
      install: async () => {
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
      }
    }
  }
  const cache = join(app.getPath('userData'), 'desktop-releases')
  await mkdir(cache, { recursive: true, mode: 0o700 })
  const archive = join(cache, `${asset.hash}.${target.split('.')[1]}`)
  await cacheDownload(asset, archive)
  for (const name of await readdir(cache)) {
    const file = join(cache, name)
    if (file !== archive && /^[a-f0-9]{64}\.(exe|AppImage|deb|rpm)$/.test(name)) {
      await discardUpdateFiles(file)
    }
  }
  if (!canRestart()) {
    return
  }
  if (target === 'windows.exe') {
    const directory = resolveWindowsUpdateInstallDirectory(process.platform, process.execPath)
    const args = ['--updated', '/S', '--force-run']
    if (directory) {
      args.push(`/D=${directory}`)
    }
    return { cancel: () => {}, install: async () => ({ execPath: archive, args }) }
  }
  if (target !== 'linux.AppImage') {
    return { systemPackage: archive }
  }
  if (!process.env.APPIMAGE) {
    throw new Error('Missing AppImage')
  }
  return prepareAppImage(process.env.APPIMAGE, archive)
}

export async function offerDesktopUpdate(
  manual: boolean,
  wanted: () => boolean,
  automatic: () => boolean,
  delayDays: number
) {
  const target = await installation()
  if (!target) {
    return 'unsupported'
  }
  const asset = await publishedRelease(OWN_VERSION, target, manual ? 0 : delayDays)
  if (!asset) {
    return 'current'
  }
  const auto = !manual && automatic()
  const ready = () =>
    (manual || (wanted() && automatic() === auto)) &&
    !blocked(auto) &&
    (auto || Boolean(BrowserWindow.getFocusedWindow()))
  if (!manual && !wanted()) {
    return 'later'
  }
  if (!manual && !auto && (target === 'linux.deb' || target === 'linux.rpm')) {
    return 'unsupported'
  }
  const stage = await prepare(asset, target, ready)
  if (!stage) {
    const window = BrowserWindow.getFocusedWindow()
    if (manual && window) {
      await dialog.showMessageBox(window, {
        message: t(
          'ownRelease.wait',
          'The update is downloaded. Unfold will wait until local work can continue safely.'
        )
      })
    }
    return 'busy'
  }
  if ('systemPackage' in stage && stage.systemPackage) {
    if (
      (await publishedRelease(OWN_VERSION, target, manual ? 0 : delayDays))?.hash !== asset.hash ||
      !ready()
    ) {
      return 'busy'
    }
    const error = await shell.openPath(stage.systemPackage)
    if (error) {
      throw new Error(error)
    }
    return 'later'
  }
  if (!stage.install || !stage.cancel) {
    return 'busy'
  }
  let pending = false
  try {
    if (!ready()) {
      return 'busy'
    }
    if (!auto) {
      const window = BrowserWindow.getFocusedWindow()
      if (!window) {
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
      if (response !== 1) {
        return 'later'
      }
    }
    if (
      (await publishedRelease(OWN_VERSION, target, manual ? 0 : delayDays))?.hash !== asset.hash
    ) {
      return 'busy'
    }
    if ((await getMacUpdateRunningInstances()).length || !ready()) {
      return 'busy'
    }
    pending = true
    requestReleaseRestart(stage.install, stage.cancel)
    return 'restarting'
  } finally {
    if (!pending) {
      stage.cancel()
    }
  }
}
