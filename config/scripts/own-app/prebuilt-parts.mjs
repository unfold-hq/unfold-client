import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../../..')
const PREBUILT = join(ROOT, 'native', 'own-app-prebuilt')
const RECORD = join(PREBUILT, 'sources.json')
const PARTS = {
  'computer-use-macos': {
    built: 'native/computer-use-macos/.build/release/Unfold Computer Use.app',
    sources: [
      'native/computer-use-macos',
      'resources/build/icon.icns',
      'config/scripts/native-build/macos/build-computer-macos.mjs'
    ],
    command: 'ORCA_COMPUTER_MACOS_SIGN_IDENTITY=- pnpm run build:computer-macos, on a Mac'
  },
  'menu-bar-macos': {
    built: 'native/menu-bar-macos/.build/release/Unfold Menu Bar.app',
    sources: [
      'native/menu-bar-macos',
      'config/scripts/native-build/macos/build-menu-bar-macos.mjs'
    ],
    command: 'pnpm run build:menu-bar-macos, on a Mac'
  }
}

const prebuilt = (part) => join(PREBUILT, PARTS[part].built.split('/').at(-1))

function hashOfSources(part) {
  const files = execFileSync('git', ['ls-files', '-z', '--', ...PARTS[part].sources], {
    cwd: ROOT,
    encoding: 'utf8'
  })
    .split('\0')
    .filter(Boolean)
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const hash = createHash('sha256').update(version)
  for (const file of files) {
    hash.update(`\0${file}\0`).update(readFileSync(join(ROOT, file)))
  }
  return hash.digest('hex')
}

function replaceWith(source, destination) {
  rmSync(destination, { recursive: true, force: true })
  mkdirSync(dirname(destination), { recursive: true })
  cpSync(source, destination, { recursive: true, verbatimSymlinks: true })
}

export function placePrebuiltParts() {
  const recorded = JSON.parse(readFileSync(RECORD, 'utf8'))
  for (const [part, { built, command }] of Object.entries(PARTS)) {
    if (recorded[part] !== hashOfSources(part)) {
      throw new Error(
        `The sources of ${part} changed after it was built. Run ${command}, then node config/scripts/own-app/prebuilt-parts.mjs record ${part}`
      )
    }
    replaceWith(prebuilt(part), join(ROOT, built))
  }
}

export function recordPrebuiltParts(parts) {
  const recorded = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')) : {}
  for (const part of parts) {
    replaceWith(join(ROOT, PARTS[part].built), prebuilt(part))
    recorded[part] = hashOfSources(part)
  }
  writeFileSync(RECORD, `${JSON.stringify(recorded, null, 2)}\n`)
}

if (process.argv[1] === import.meta.filename) {
  const [action, ...parts] = process.argv.slice(2)
  const known = parts.every((part) => part in PARTS)
  if (action === 'use' && parts.length === 0) {
    placePrebuiltParts()
  } else if (action === 'record' && parts.length > 0 && known) {
    recordPrebuiltParts(parts)
  } else {
    console.error(`usage: prebuilt-parts.mjs use | record <${Object.keys(PARTS).join('|')}>...`)
    process.exit(2)
  }
}
