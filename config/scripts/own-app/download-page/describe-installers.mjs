import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { ownVersion } from '../own-version.mjs'
import { downloadPage } from './page.mjs'
import { homebrewCask, releaseFor, scoopManifest } from './release-files.mjs'

const version = ownVersion()
const SYSTEMS = [
  { system: 'mac', label: 'Mac', ending: 'mac-arm64.zip' },
  { system: 'windows', label: 'Windows', ending: 'windows.exe' },
  { system: 'linux', label: 'Linux', ending: 'linux.AppImage' }
]
const LINUX_PACKAGES = [
  { system: 'linux', label: 'Debian, Ubuntu', ending: 'linux.deb' },
  { system: 'linux', label: 'Fedora', ending: 'linux.rpm' }
]

async function sha256Of(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

async function describeInstaller(folder, { system, label, ending }) {
  const name = `Unfold-Desktop-${version}-${ending}`
  const path = join(folder, name)
  return { system, name, label, bytes: (await stat(path)).size, sha256: await sha256Of(path) }
}

const { values } = parseArgs({
  options: { installers: { type: 'string' }, date: { type: 'string' }, out: { type: 'string' } }
})
if (!values.installers || !values.date || !values.out) {
  console.error(
    'usage: describe-installers.mjs --installers <directory> --date <yyyy-mm-dd> --out <directory>'
  )
  process.exit(2)
}

const describeAll = (installers) =>
  Promise.all(installers.map((installer) => describeInstaller(values.installers, installer)))
const [files, packages] = await Promise.all([describeAll(SYSTEMS), describeAll(LINUX_PACKAGES)])
const described = { version, date: values.date, files, packages }
const asJson = (value) => `${JSON.stringify(value, null, 2)}\n`

await mkdir(values.out, { recursive: true })
await Promise.all([
  writeFile(join(values.out, 'index.html'), downloadPage(described)),
  writeFile(join(values.out, 'release.json'), asJson(releaseFor(described))),
  writeFile(join(values.out, `release-${version}.json`), asJson(releaseFor(described))),
  writeFile(join(values.out, 'unfold-desktop.json'), asJson(scoopManifest(described))),
  writeFile(join(values.out, 'unfold-desktop.rb'), homebrewCask(described))
])
console.log(`[installers] ${version}: ${(await readdir(values.out)).join(', ')}`)
