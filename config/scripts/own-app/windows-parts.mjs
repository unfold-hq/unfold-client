import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit'
import { APP_DISPLAY_NAME, APP_FILE_NAME } from './app-names.mjs'

const ENGLISH = { lang: 1033, codepage: 1200 }
const PUBLISHER = 'WebGrip'
const RENAMED_FILES = [
  ['Orca.exe', `${APP_FILE_NAME}.exe`],
  ['Orca_wer.dll', `${APP_FILE_NAME}_wer.dll`]
]
const OWN_LAUNCHERS = ['orca.exe', 'orca-administrator-restart.exe']
const COPYRIGHT = 'See LICENSE and THIRD-PARTY-NOTICES.md'

function numericVersion(version) {
  const [major, minor, patch] = version.split(/[-+]/)[0].split('.').map(Number)
  return [major, minor, patch, 0]
}

export function brandWindowsExecutable(bytes, { icon, version, originalFilename }) {
  const executable = NtExecutable.from(bytes, { ignoreCert: true })
  const resources = NtExecutableResource.from(executable)
  const icons = Data.IconFile.from(icon).icons.map((item) => item.data)
  for (const group of Resource.IconGroupEntry.fromEntries(resources.entries)) {
    Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group.id, group.lang, icons)
  }
  const [info] = Resource.VersionInfo.fromEntries(resources.entries)
  info.setFileVersion(...numericVersion(version), ENGLISH.lang)
  info.setProductVersion(...numericVersion(version), ENGLISH.lang)
  info.setStringValues(ENGLISH, {
    CompanyName: PUBLISHER,
    FileDescription: APP_DISPLAY_NAME,
    InternalName: APP_FILE_NAME,
    LegalCopyright: COPYRIGHT,
    OriginalFilename: originalFilename,
    ProductName: APP_DISPLAY_NAME
  })
  info.outputToResourceEntries(resources.entries)
  resources.outputResource(executable)
  return Buffer.from(executable.generate())
}

export function renameWindowsParts(app, { icon, version }) {
  for (const [from, to] of RENAMED_FILES) {
    renameSync(join(app, from), join(app, to))
  }
  const main = join(app, `${APP_FILE_NAME}.exe`)
  writeFileSync(
    main,
    brandWindowsExecutable(readFileSync(main), {
      icon: readFileSync(icon),
      version,
      originalFilename: `${APP_FILE_NAME}.exe`
    })
  )
}

export function replaceWindowsLaunchers(app, root) {
  const built = join(root, 'native', 'windows-cli-launcher', '.build')
  for (const launcher of OWN_LAUNCHERS) {
    const ours = join(built, launcher)
    if (!existsSync(ours)) {
      throw new Error(`Build the Windows launchers first (build-windows-launchers.mjs): ${ours}`)
    }
    const destination = join(app, 'resources', 'bin', launcher)
    rmSync(destination)
    copyFileSync(ours, destination)
  }
}
