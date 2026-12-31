import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { NODE_RUNTIME_PIN } from '../../../src/shared/node-runtime/node-runtime-pin.ts'
import { providerExecFingerprint } from '../native-build/posix/build-provider-exec.mjs'
import {
  MANIFEST_SCHEMA_VERSION,
  SLOT_NAPI_VERSION,
  findSlotProblems,
  sha256Of
} from '../orcad-distribution/prebuilds/orcad-prebuild-slot-contents.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const PREBUILDS = join(ROOT, 'out', 'orcad-prebuilds')
const SLOT = 'linux-x64-glibc'
const OLDEST_GLIBC = '2.28'
const OFFICIAL_FILE_PER_PART = {
  'journal-file-lock': 'node_modules/node-pty/build/Release/journal-file-lock',
  'pty.node': 'node_modules/node-pty/build/Release/pty.node',
  'provider-exec/orca-provider-exec': 'bin/orca-provider-exec',
  'terminal-host/orca-terminal-host': 'bin/orca-terminal-host',
  'worktree-cow-clone/orca-worktree-cow-clone': 'bin/orca-worktree-cow-clone'
}

function placeForTheCodeBuild(providerExec) {
  const built = join(ROOT, 'native/provider-exec/.build/linux-x64/orca-provider-exec')
  cpSync(providerExec, built)
  writeFileSync(`${built}.sha256`, providerExecFingerprint(ROOT, 'linux-x64', 'docker'))
}

const { values } = parseArgs({ options: { official: { type: 'string' } } })
if (!values.official) {
  console.error('usage: take-server-parts.mjs --official <unpacked official Linux app>')
  process.exit(2)
}
const official = join(resolve(values.official), 'resources', 'orcad-template', 'targets', SLOT)

rmSync(PREBUILDS, { recursive: true, force: true })
mkdirSync(PREBUILDS, { recursive: true })
const files = {}
for (const [part, officialFile] of Object.entries(OFFICIAL_FILE_PER_PART)) {
  const taken = join(PREBUILDS, SLOT, part)
  cpSync(join(official, officialFile), taken)
  files[part] = sha256Of(taken)
}
placeForTheCodeBuild(join(official, OFFICIAL_FILE_PER_PART['provider-exec/orca-provider-exec']))
const manifest = {
  schemaVersion: MANIFEST_SCHEMA_VERSION,
  module: 'node-pty',
  version: createRequire(import.meta.url)('node-pty/package.json').version,
  napi: SLOT_NAPI_VERSION,
  nodeHeaders: NODE_RUNTIME_PIN.version,
  slots: {
    [SLOT]: {
      platform: 'linux',
      arch: 'x64',
      libc: 'glibc',
      glibc: OLDEST_GLIBC,
      napi: SLOT_NAPI_VERSION,
      files
    }
  }
}
writeFileSync(join(PREBUILDS, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
const problems = findSlotProblems(manifest, PREBUILDS, [SLOT])
if (problems.length > 0) {
  throw new Error(problems.join('\n'))
}
console.log(`[take-server-parts] ${Object.keys(files).length} parts from ${official}`)
