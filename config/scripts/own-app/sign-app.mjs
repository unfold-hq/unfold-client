import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { linuxTool } from './linux-tools.mjs'
import { ownMachOFiles, signingOrder } from './mac-parts.mjs'
import { withoutSignature } from './mac-signature.mjs'

const require = createRequire(import.meta.url)
const {
  verifyPackagedOrcadTemplate
} = require('../orcad-distribution/template/verify-packaged-orcad-template.cjs')

const run = (command, args) => execFileSync(command, args, { stdio: ['ignore', 'ignore', 'pipe'] })
const isFramework = (path) => path.endsWith('.framework')
const named = (identifier, option) => (identifier === '-' ? [] : [option, identifier])

function signOnMac(app) {
  const asThisMac = ['--force', '--sign', '-']
  for (const [identifier, path] of signingOrder(app)) {
    run('codesign', [
      ...asThisMac,
      ...(isFramework(path) ? ['--deep'] : []),
      ...named(identifier, '--identifier'),
      join(app, path)
    ])
  }
  run('codesign', [...asThisMac, app])
  run('codesign', ['--verify', '--deep', '--strict', app])
}

async function signOnLinux(app) {
  const rcodesign = await linuxTool('rcodesign')
  for (const path of ownMachOFiles(app)) {
    const file = join(app, path)
    writeFileSync(file, withoutSignature(readFileSync(file)))
  }
  for (const [identifier, path] of signingOrder(app)) {
    run(rcodesign, [
      'sign',
      ...(isFramework(path) ? [] : ['--shallow']),
      ...named(identifier, '--binary-identifier'),
      join(app, path)
    ])
  }
  run(rcodesign, ['sign', '--shallow', app])
}

export async function signApp(app) {
  await (process.platform === 'darwin' ? signOnMac(app) : signOnLinux(app))
  verifyPackagedOrcadTemplate(join(app, 'Contents', 'Resources'))
}

if (process.argv[1] === import.meta.filename) {
  await signApp(process.argv[2])
}
