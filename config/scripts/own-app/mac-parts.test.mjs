import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { signingOrder } from './mac-parts.mjs'

const MACH_O = Buffer.from('cffaedfe00000000', 'hex')
const made = []

function appWith(programs) {
  const app = join(mkdtempSync(join(tmpdir(), 'mac-parts-')), 'Unfold.app')
  made.push(dirname(app))
  for (const [path, content] of [
    [
      'Contents/Info.plist',
      '<plist><dict><key>CFBundleExecutable</key><string>Unfold</string></dict></plist>'
    ],
    ...programs.map((path) => [path, MACH_O])
  ]) {
    mkdirSync(dirname(join(app, path)), { recursive: true })
    writeFileSync(join(app, path), content)
  }
  return app
}

afterEach(() => {
  for (const directory of made.splice(0)) {
    rmSync(directory, { recursive: true })
  }
})

describe('signingOrder', () => {
  it('leaves programs alone whose checksum the light server records', () => {
    const app = appWith([
      'Contents/MacOS/Unfold',
      'Contents/MacOS/orca-process-query',
      'Contents/Resources/ripgrep/darwin-arm64/rg',
      'Contents/Resources/agent-browser-darwin-arm64',
      'Contents/Resources/orcad-template/targets/darwin-arm64/bin/orca-provider-exec'
    ])

    expect(signingOrder(app).map(([, path]) => path)).toEqual(['Contents/MacOS/orca-process-query'])
  })
})
