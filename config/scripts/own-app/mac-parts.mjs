import { createHash } from 'node:crypto'
import {
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { getRawHeader } from '@electron/asar'
import {
  APP_DISPLAY_NAME,
  APP_FILE_NAME,
  BUNDLE_ID,
  replaceBundleIdInBinary,
  replaceUpstreamNames
} from './app-names.mjs'
import { ownVersion } from './own-version.mjs'

const require = createRequire(import.meta.url)
const { rewriteMachOUuids } = require('../desktop-distribution/macos/macos-executable-uuid.cjs')
const {
  daemonClosure,
  macTerminalHostPaths
} = require('../macos/terminal-host-bundle/macos-terminal-host-bundle.cjs')

const HELPER_KINDS = ['', ' (GPU)', ' (Plugin)', ' (Renderer)']
const MACH_O_MAGICS = new Set(['cffaedfe', 'cafebabe', 'cafebabf'])
const ICONS = [
  'Contents/Resources/icon.icns',
  'Contents/Helpers/Unfold Agents.app/Contents/Resources/icon.icns',
  'Contents/Resources/Unfold Computer Use.app/Contents/Resources/AppIcon.icns'
]
const RESPONSIBLE_FOR_TERMINALS = [
  'Contents/MacOS/Unfold',
  'Contents/Helpers/Unfold Agents.app/Contents/MacOS/Unfold Agents',
  'Contents/Helpers/Unfold Agents.app/Contents/MacOS/orca-terminal-host'
]
const OWN_NATIVE_APPS = [
  ['computer-use-macos', 'Unfold Computer Use.app'],
  ['menu-bar-macos', 'Unfold Menu Bar.app']
]
const PARTS_WITH_RECORDED_CHECKSUMS = [
  'Contents/Resources/orcad-template/',
  'Contents/Resources/ripgrep/',
  'Contents/Resources/agent-browser-'
]
const ONLY_FOR_THE_OFFICIAL_APP = [
  'Contents/CodeResources',
  'Contents/Resources/Assets.car',
  'Contents/_CodeSignature'
]

export const MAC_PART_RENAMES = [
  ['Contents/MacOS/Orca', 'Contents/MacOS/Unfold'],
  ...HELPER_KINDS.flatMap((kind) => [
    [`Contents/Frameworks/Orca Helper${kind}.app`, `Contents/Frameworks/Unfold Helper${kind}.app`],
    [
      `Contents/Frameworks/Unfold Helper${kind}.app/Contents/MacOS/Orca Helper${kind}`,
      `Contents/Frameworks/Unfold Helper${kind}.app/Contents/MacOS/Unfold Helper${kind}`
    ]
  ]),
  ['Contents/Helpers/Orca Agents.app', 'Contents/Helpers/Unfold Agents.app'],
  [
    'Contents/Helpers/Unfold Agents.app/Contents/MacOS/Orca Agents',
    'Contents/Helpers/Unfold Agents.app/Contents/MacOS/Unfold Agents'
  ],
  ['Contents/Resources/Orca Computer Use.app', 'Contents/Resources/Unfold Computer Use.app'],
  ['Contents/Resources/Orca Menu Bar.app', 'Contents/Resources/Unfold Menu Bar.app']
]

export function renamedMacPath(path) {
  return MAC_PART_RENAMES.reduce(
    (current, [from, to]) =>
      current === from || current.startsWith(`${from}/`)
        ? to + current.slice(from.length)
        : current,
    path
  )
}

export function filesUnder(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .toSorted()
}

export function isMachO(file) {
  if (lstatSync(file).isSymbolicLink()) {
    return false
  }
  const handle = openSync(file)
  const magic = Buffer.alloc(4)
  readSync(handle, magic, 0, 4, 0)
  closeSync(handle)
  return MACH_O_MAGICS.has(magic.toString('hex'))
}

function withAppVersion(plist) {
  const version = ownVersion()
  for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) {
    const field = new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*</string>`)
    if (!field.test(plist)) {
      throw new Error(`Missing ${key} in Contents/Info.plist`)
    }
    plist = plist.replace(field, (_, prefix) => `${prefix}${version}</string>`)
  }
  return plist
}

function rewritePlist(app, path) {
  const file = join(app, path)
  const renamed = replaceUpstreamNames(readFileSync(file, 'utf8'))
  const isApp = path === 'Contents/Info.plist'
  writeFileSync(
    file,
    isApp
      ? withAppVersion(renamed)
          .replace(
            /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*<\/string>/,
            `$1${APP_FILE_NAME}</string>\n    <key>LSHasLocalizedDisplayName</key>\n    <true/>`
          )
          .replace(/\s*<key>CFBundleIconName<\/key>\s*<string>[^<]*<\/string>/, '')
      : renamed
  )
}

function writeDisplayNames(app) {
  const resources = join(app, 'Contents', 'Resources')
  for (const language of readdirSync(resources).filter((name) => name.endsWith('.lproj'))) {
    writeFileSync(
      join(resources, language, 'InfoPlist.strings'),
      `"CFBundleDisplayName" = "${APP_DISPLAY_NAME}";\n`
    )
  }
}

const mayChange = (path) => !PARTS_WITH_RECORDED_CHECKSUMS.some((part) => path.startsWith(part))

const belongsToThisApp = (path) => !path.includes('.framework/') && mayChange(path)

export function ownMachOFiles(app) {
  return filesUnder(app).filter((path) => mayChange(path) && isMachO(join(app, path)))
}

function rewriteBinary(app, path) {
  const file = join(app, path)
  const before = readFileSync(file)
  const after = replaceBundleIdInBinary(before)
  if (RESPONSIBLE_FOR_TERMINALS.includes(path)) {
    rewriteMachOUuids(after, BUNDLE_ID, APP_FILE_NAME)
  }
  if (!after.equals(before)) {
    writeFileSync(file, after)
  }
}

export function renameMacParts(app, icon) {
  for (const [from, to] of MAC_PART_RENAMES) {
    renameSync(join(app, from), join(app, to))
  }
  for (const path of ONLY_FOR_THE_OFFICIAL_APP) {
    rmSync(join(app, path), { recursive: true, force: true })
  }
  for (const path of ICONS) {
    copyFileSync(icon, join(app, path))
  }
  for (const path of filesUnder(app).filter(belongsToThisApp)) {
    if (path.endsWith('Info.plist')) {
      rewritePlist(app, path)
    } else if (isMachO(join(app, path))) {
      rewriteBinary(app, path)
    }
  }
  writeDisplayNames(app)
}

export function replaceNativeApps(app, root) {
  for (const [folder, name] of OWN_NATIVE_APPS) {
    const built = join(root, 'native', folder, '.build', 'release', name)
    if (existsSync(built)) {
      const packaged = join(app, 'Contents', 'Resources', name)
      rmSync(packaged, { recursive: true })
      cpSync(built, packaged, { recursive: true, verbatimSymlinks: true })
    }
  }
}

export function replaceDaemonCode(app) {
  const ours = join(app, 'Contents', 'Resources', 'app.asar.unpacked', 'out')
  const { daemon, outPackageJson } = macTerminalHostPaths(app)
  const theirs = join(daemon, 'out', 'main')
  rmSync(theirs, { recursive: true })
  for (const file of daemonClosure(join(ours, 'main'))) {
    const destination = join(theirs, relative(join(ours, 'main'), file))
    mkdirSync(dirname(destination), { recursive: true })
    cpSync(file, destination)
  }
  copyFileSync(join(ours, 'package.json'), outPackageJson)
}

export function recordArchiveHash(app, archive) {
  const plist = join(app, 'Contents', 'Info.plist')
  const hash = createHash('sha256').update(getRawHeader(archive).headerString).digest('hex')
  const before = readFileSync(plist, 'utf8')
  const recorded =
    /(<key>ElectronAsarIntegrity<\/key>[\s\S]*?<key>hash<\/key>\s*<string>)[a-f0-9]{64}/
  if (!recorded.test(before)) {
    throw new Error(`${plist} records no hash of the app archive`)
  }
  writeFileSync(plist, before.replace(recorded, `$1${hash}`))
}

export function signingOrder(app) {
  const paths = filesUnder(app)
  const bundles = [
    ...new Set(
      paths.flatMap((path) => {
        const parts = path.split('/')
        return parts
          .map((part, index) => (/\.(?:app|framework)$/.test(part) ? index : -1))
          .filter((index) => index !== -1)
          .map((index) => parts.slice(0, index + 1).join('/'))
      })
    )
  ].toSorted((one, other) => other.split('/').length - one.split('/').length)
  const mainExecutables = new Set(
    ['', ...bundles.filter((bundle) => bundle.endsWith('.app'))].map((bundle) => {
      const plist = readFileSync(join(app, bundle, 'Contents', 'Info.plist'), 'utf8')
      const [, name] = /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)/.exec(plist)
      return join(bundle, 'Contents', 'MacOS', name)
    })
  )
  const loose = paths.filter(
    (path) => belongsToThisApp(path) && !mainExecutables.has(path) && isMachO(join(app, path))
  )
  return [
    ...loose.map((path) => [RESPONSIBLE_FOR_TERMINALS.includes(path) ? BUNDLE_ID : '-', path]),
    ...bundles.map((path) => ['-', path])
  ].filter(([, path]) => existsSync(join(app, path)))
}
