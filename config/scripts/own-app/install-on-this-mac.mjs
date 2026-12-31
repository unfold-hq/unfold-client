import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { APP_DISPLAY_NAME, APP_FILE_NAME } from './app-names.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const TOOLS = 'config/scripts/own-app'
const STAGING = join(ROOT, 'out', 'own-app')

function fail(message) {
  console.error(message)
  process.exit(1)
}

function run(command, args, { cwd = ROOT, env = {} } = {}) {
  return new Promise((done, stop) => {
    console.log(`> ${command} ${args.join(' ')}`)
    const started = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: 'inherit'
    })
    started.once('error', stop)
    started.once('exit', (code) =>
      code === 0 ? done() : stop(new Error(`${command} ${args.join(' ')} ended with ${code}`))
    )
  })
}

function appVersion(app) {
  return execFileSync(
    '/usr/bin/plutil',
    ['-extract', 'CFBundleShortVersionString', 'raw', join(app, 'Contents', 'Info.plist')],
    { encoding: 'utf8' }
  ).trim()
}

function isRunning(app) {
  try {
    execFileSync('/usr/bin/pgrep', ['-f', join(app, 'Contents', 'MacOS')])
    return true
  } catch {
    return false
  }
}

async function signWithPackagesInstalledAbove(app) {
  const { signApp } = await import('./sign-app.mjs')
  await signApp(app)
}

const { values } = parseArgs({
  options: {
    official: { type: 'string', default: '/Applications/Orca.app' },
    to: { type: 'string', default: '/Applications' }
  }
})
const applications = resolve(values.to)
const target = join(applications, `${APP_FILE_NAME}.app`)
const earlierInstalls = [target, join(applications, `${APP_DISPLAY_NAME}.app`)]
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

if (process.platform !== 'darwin') {
  fail('This installs the app on the Mac it runs on.')
}
if (!existsSync(values.official)) {
  fail(`Put the official Orca ${version} at ${values.official}, or name it with --official.`)
}
if (appVersion(values.official) !== version) {
  fail(`${values.official} is ${appVersion(values.official)}. This source needs ${version}.`)
}
if (earlierInstalls.some((app) => existsSync(app) && isRunning(app))) {
  fail(`Quit ${APP_DISPLAY_NAME} first.`)
}

await run('pnpm', ['install', '--frozen-lockfile'])
await run('pnpm', ['install', '--frozen-lockfile'], { cwd: join(ROOT, 'mobile') })
await run('pnpm', ['run', 'build:release:javascript:desktop'])
await Promise.all([
  run('pnpm', ['run', 'build:menu-bar-macos']),
  run('pnpm', ['run', 'build:computer-macos'], { env: { ORCA_COMPUTER_MACOS_SIGN_IDENTITY: '-' } }),
  run('pnpm', ['run', 'build:mobile-web'])
])
const onlyTargetThisMacCanBuild = `darwin-${process.arch}`
await run('pnpm', ['run', 'build:orcad-template', '--targets', onlyTargetThisMacCanBuild])
await run('node', [`${TOOLS}/package-app.mjs`, '--official', values.official, '--out', STAGING])
await run('node', [`${TOOLS}/check-no-maker-hosts.mjs`, STAGING])
const built = join(STAGING, `${APP_FILE_NAME}.app`)
await signWithPackagesInstalledAbove(built)
for (const app of earlierInstalls.filter((earlier) => existsSync(earlier))) {
  renameSync(app, join(homedir(), '.Trash', `${basename(app, '.app')} ${Date.now()}.app`))
}
renameSync(built, target)
console.log(`${APP_DISPLAY_NAME} is at ${target}`)
