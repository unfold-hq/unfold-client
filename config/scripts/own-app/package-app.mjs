import {
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { createPackageFromStreams, extractFile, listPackage, statFile } from '@electron/asar'
import { minimatch } from 'minimatch'
import { APP_FILE_NAME, DATA_FOLDER, replaceUpstreamNames } from './app-names.mjs'
import {
  filesUnder,
  recordArchiveHash,
  renameMacParts,
  replaceDaemonCode,
  replaceNativeApps
} from './mac-parts.mjs'
import { replaceMakerHosts } from './maker-hosts.mjs'
import { ownVersion } from './own-version.mjs'
import { renameWindowsParts, replaceWindowsLaunchers } from './windows-parts.mjs'

const require = createRequire(import.meta.url)
const { asarUnpack } = require('../../electron-builder.config.cjs')
const {
  compactPackagedOrcadTemplate
} = require('../orcad-distribution/template/compact-packaged-orcad-template.cjs')
const {
  verifyPackagedOrcadTemplate
} = require('../orcad-distribution/template/verify-packaged-orcad-template.cjs')

const ROOT = resolve(import.meta.dirname, '../../..')
const PACKAGED_OUTPUTS = [
  'package.json',
  'cli',
  'main',
  'mobile-web',
  'preload',
  'renderer',
  'shared'
]
const NEVER_PACKAGED = /\.map$|\.test\.js$|(?:^|\/)\.vite(?:\/|$)/
const OFFICIAL_CODE_WE_REPLACE = ['app.asar', 'app.asar.unpacked', 'node-compile-cache', 'runtime']
const REWRITABLE = /\.(?:[cm]?js|json|md|css|html|svg|yml|txt|sh)$/
const TEMPLATE_MANIFEST = 'orcad-template.json'
const OUR_LOOSE_FILES = [
  ['resources/skills', 'skills'],
  ['resources/native-chat-visuals', 'native-chat-visuals'],
  ['resources/plugins/declarative', 'plugins/declarative'],
  ['resources/plugins/types', 'plugins/types'],
  ['resources/plugins/launch', 'plugins/launch'],
  ['resources/licenses', 'licenses'],
  ['LICENSE', 'licenses/LICENSE'],
  ['THIRD-PARTY-NOTICES.md', 'licenses/THIRD-PARTY-NOTICES.md']
]
const IDENTITY_FIELDS = ['name', 'productName', 'license', 'description', 'homepage', 'author']
const OUR_FILES_PER_PLATFORM = {
  mac: [['resources/darwin/bin/orca', 'bin/orca']],
  linux: [['resources/linux/bin/orca-ide', 'bin/orca-ide']],
  windows: [
    ['resources/win32/bin/orca.cmd', 'bin/orca.cmd'],
    ['native/computer-use-windows/runtime.ps1', 'computer-use-windows/runtime.ps1'],
    ['out/relay/wsl', 'relay/wsl']
  ]
}

const isUnpacked = (file) => asarUnpack.some((glob) => minimatch(file, glob, { dot: true }))

function officialArchiveFiles(archive) {
  return listPackage(archive, { isPack: false })
    .map((path) => path.replace(/^\//, ''))
    .map((path) => ({ path, entry: statFile(archive, path) }))
    .filter(({ entry }) => !('files' in entry))
}

function assertSameUnpackRules(files) {
  const different = files.filter(({ path, entry }) => Boolean(entry.unpacked) !== isUnpacked(path))
  if (different.length > 0) {
    throw new Error(
      `The official package unpacks other files than this source does: ${different
        .slice(0, 5)
        .map(({ path }) => path)
        .join(', ')}`
    )
  }
}

function ownManifest(official) {
  const ours = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const identity = Object.fromEntries(IDENTITY_FIELDS.map((field) => [field, ours[field]]))
  return `${JSON.stringify({ ...JSON.parse(official.toString()), ...identity }, null, 2)}\n`
}

function stageArchiveSource(staging, archive, officialFiles) {
  const source = join(staging, 'app')
  mkdirSync(source, { recursive: true })
  for (const { path } of officialFiles.filter(({ path }) => !path.startsWith('out/'))) {
    if (path.startsWith('.')) {
      continue
    }
    const ours = join(ROOT, path)
    const destination = join(source, path)
    mkdirSync(dirname(destination), { recursive: true })
    if ((path.startsWith('resources/') || path === 'LICENSE') && existsSync(ours)) {
      cpSync(ours, destination)
    } else if (path === 'package.json') {
      writeFileSync(destination, ownManifest(extractFile(archive, path)))
    } else {
      writeFileSync(destination, extractFile(archive, path))
    }
  }
  for (const output of PACKAGED_OUTPUTS) {
    cpSync(join(ROOT, 'out', output), join(source, 'out', output), {
      recursive: true,
      filter: (path) => !NEVER_PACKAGED.test(relative(ROOT, path))
    })
  }
  return source
}

async function writeArchive(source, archive) {
  const directories = new Set()
  const streams = []
  for (const path of filesUnder(source)) {
    const parents = []
    for (let parent = dirname(path); parent !== '.'; parent = dirname(parent)) {
      parents.unshift(parent)
    }
    for (const parent of parents.filter((candidate) => !directories.has(candidate))) {
      directories.add(parent)
      streams.push({ type: 'directory', path: parent, unpacked: false })
    }
    const absolute = join(source, path)
    streams.push({
      type: 'file',
      path,
      unpacked: isUnpacked(path),
      stat: statSync(absolute),
      streamGenerator: () => createReadStream(absolute)
    })
  }
  const written = await createPackageFromStreams(archive, streams)
  if (written && !written.closed) {
    await new Promise((done, fail) => written.once('close', done).once('error', fail))
  }
}

function replaceServerTemplate(resources) {
  const template = join(resources, 'orcad-template')
  const officialManifest = JSON.parse(readFileSync(join(template, TEMPLATE_MANIFEST), 'utf8'))
  const targets = join(resources, 'orcad-template-targets')
  cpSync(join(template, 'targets'), targets, { recursive: true })
  rmSync(template, { recursive: true })
  const ours = join(ROOT, 'out', 'orcad-template')
  const ourManifest = JSON.parse(readFileSync(join(ours, TEMPLATE_MANIFEST), 'utf8'))
  cpSync(ours, template, {
    recursive: true,
    filter: (path) => relative(ours, path).split('/')[0] !== 'targets'
  })
  cpSync(targets, join(template, 'targets'), { recursive: true })
  rmSync(targets, { recursive: true })
  writeFileSync(
    join(template, TEMPLATE_MANIFEST),
    `${JSON.stringify(
      {
        schemaVersion: officialManifest.schemaVersion,
        packagedCommonPaths: {},
        commonSha256: ourManifest.commonSha256,
        targets: officialManifest.targets
      },
      null,
      2
    )}\n`
  )
  compactPackagedOrcadTemplate(resources)
}

function copyOurLooseFiles(resources, platform) {
  rmSync(join(resources, 'plugins', 'launch'), { recursive: true })
  for (const [from, to] of [...OUR_LOOSE_FILES, ...OUR_FILES_PER_PLATFORM[platform]]) {
    cpSync(join(ROOT, from), join(resources, to), { recursive: true })
  }
}

function rewriteLooseText(resources) {
  const own = ['app.asar.unpacked', 'orcad-template', 'licenses', 'plugins']
  for (const path of filesUnder(resources)) {
    if (own.includes(path.split('/')[0]) || !REWRITABLE.test(path)) {
      continue
    }
    const file = join(resources, path)
    const before = readFileSync(file, 'utf8')
    const after = replaceUpstreamNames(replaceMakerHosts(before))
    if (after !== before) {
      writeFileSync(file, after)
    }
  }
}

function platformOf(app) {
  if (existsSync(join(app, 'Contents'))) {
    return 'mac'
  }
  return existsSync(join(app, 'Orca.exe')) ? 'windows' : 'linux'
}

const { values } = parseArgs({
  options: { official: { type: 'string' }, out: { type: 'string' } }
})
if (!values.official || !values.out) {
  console.error(
    'usage: package-app.mjs --official <Orca.app, or unpacked Linux or Windows app> --out <directory>'
  )
  process.exit(2)
}
const official = resolve(values.official)
const platform = platformOf(official)
const isMac = platform === 'mac'
const app = join(resolve(values.out), isMac ? `${APP_FILE_NAME}.app` : DATA_FOLDER)
const inside = isMac ? join('Contents', 'Resources') : 'resources'
const resources = join(app, inside)
const staging = join(resolve(values.out), '.staging')

rmSync(app, { recursive: true, force: true })
rmSync(staging, { recursive: true, force: true })
cpSync(official, app, { recursive: true, verbatimSymlinks: true })

if (platform === 'linux') {
  rmSync(join(resources, 'linux', 'packaging'), { recursive: true, force: true })
}

const officialArchive = join(official, inside, 'app.asar')
const officialFiles = officialArchiveFiles(officialArchive)
assertSameUnpackRules(officialFiles)
for (const name of OFFICIAL_CODE_WE_REPLACE) {
  rmSync(join(resources, name), { recursive: true, force: true })
}
const source = stageArchiveSource(staging, officialArchive, officialFiles)
const archive = join(resources, 'app.asar')
await writeArchive(source, archive)
rewriteLooseText(resources)
replaceServerTemplate(resources)
copyOurLooseFiles(resources, platform)
writeFileSync(
  join(resources, 'app-update.yml'),
  `provider: generic\nurl: https://updates.invalid\nupdaterCacheDirName: ${DATA_FOLDER}-updater\n`
)
if (isMac) {
  writeFileSync(join(resources, 'idle-release-updates'), '1')
  renameMacParts(app, join(ROOT, 'resources', 'build', 'icon.icns'))
  replaceNativeApps(app, ROOT)
  replaceDaemonCode(app)
  recordArchiveHash(app, archive)
}
if (platform === 'windows') {
  renameWindowsParts(app, {
    icon: join(ROOT, 'resources', 'build', 'icon.ico'),
    version: ownVersion()
  })
  replaceWindowsLaunchers(app, ROOT)
}
rmSync(staging, { recursive: true })
verifyPackagedOrcadTemplate(resources)
console.log(`[package-app] wrote ${app}`)
