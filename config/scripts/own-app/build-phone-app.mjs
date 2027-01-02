import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sevenZip } from './linux-tools.mjs'
import { phoneAppVersion } from './phone-app-version.cjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const MOBILE = join(ROOT, 'mobile')
const ANDROID = join(MOBILE, 'android')
const PHONE_PROCESSORS = 'arm64-v8a'
const OUTPUTS = {
  apk: { task: ':app:assembleRelease', file: 'app/build/outputs/apk/release/app-release.apk' },
  aab: { task: ':app:bundleRelease', file: 'app/build/outputs/bundle/release/app-release.aab' }
}

const versionInTheRepository = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8')).expo
  .version

const { values } = parseArgs({
  options: {
    version: { type: 'string', default: versionInTheRepository },
    kind: { type: 'string', default: 'apk' },
    processors: { type: 'string', default: PHONE_PROCESSORS },
    out: { type: 'string', default: join(ROOT, 'out', 'phone-app') }
  }
})
const output = OUTPUTS[values.kind]
if (!output) {
  console.error(
    'usage: build-phone-app.mjs [--version <x.y.z>] [--kind apk|aab] [--processors <abi,abi>] [--out <directory>]'
  )
  process.exit(2)
}
const { version } = phoneAppVersion(values.version)

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`)
  const { status, error } = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      EXPO_NO_TELEMETRY: '1',
      PHONE_APP_VERSION: version,
      UNFOLD_PHONE_KIND: values.kind
    }
  })
  if (error || status !== 0) {
    console.error(error?.message ?? `${command} ended with ${status}`)
    process.exit(1)
  }
}

async function checkForMakers(app) {
  const unpacked = join(values.out, 'unpacked')
  rmSync(unpacked, { recursive: true, force: true })
  run(await sevenZip(), ['x', '-bso0', `-o${unpacked}`, app], ROOT)
  run('node', [join(import.meta.dirname, 'check-no-maker-hosts.mjs'), unpacked], ROOT)
  rmSync(unpacked, { recursive: true })
}

run(
  'pnpm',
  ['exec', 'expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'],
  MOBILE
)
run(
  process.platform === 'win32' ? 'gradlew.bat' : './gradlew',
  [output.task, `-PreactNativeArchitectures=${values.processors}`, '--console=plain'],
  ANDROID
)

const processors = values.processors.replaceAll(',', '-')
const app = join(values.out, `unfold-remote-${version}-${processors}.${values.kind}`)
mkdirSync(values.out, { recursive: true })
copyFileSync(join(ANDROID, output.file), app)
await checkForMakers(app)
const checksum = createHash('sha256').update(readFileSync(app)).digest('hex')
writeFileSync(`${app}.sha256`, `${checksum}  ${basename(app)}\n`)
console.log(app)
