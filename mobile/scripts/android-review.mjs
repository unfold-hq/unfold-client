import { _android as android } from 'playwright'
import { execFileSync, fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  decodePairingOffer,
  encodePairingOffer
} from '../../src/shared/remote-runtime/pairing/pairing.ts'
import { PAIRING_OFFER_VERSION } from '../../src/shared/remote-runtime/pairing/mobile-relay-pairing-offer.ts'

const pkg = 'dev.unfoldhq.remote'
const serial = process.env.ANDROID_SERIAL
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
const adb = (...args) =>
  execFileSync(sdk ? path.join(sdk, 'platform-tools', 'adb') : 'adb', ['-s', serial, ...args], {
    encoding: 'utf8',
    timeout: 15000
  }).trim()
const [before, after, output] = process.argv.slice(2)

async function withDesktop(run) {
  const child = fork(new URL('./mock-server.ts', import.meta.url), [], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    execArgv: ['--import', 'tsx', '--conditions=orca-source'],
    env: {
      ...process.env,
      UNFOLD_ANDROID_REVIEW: '1',
      MOCK_SERVER_KEY_FILE: '',
      MOCK_REPO_COUNT: '2',
      MOCK_WORKTREE_COUNT: '2',
      MOCK_NATIVE_CHAT: '0',
      MOCK_FORKED_CHATS: '0'
    }
  })
  try {
    const [message] = await once(child, 'message', { signal: AbortSignal.timeout(15000) })
    const { port, publicKeyB64, deviceToken } = message
    const link = encodePairingOffer({
      v: PAIRING_OFFER_VERSION,
      endpoint: 'ws://10.0.2.2:' + port,
      scope: 'mobile',
      publicKeyB64,
      deviceToken
    })
    await run(link)
  } finally {
    if (child.connected) {
      child.disconnect()
    }
    child.kill()
  }
}

async function visible(device, pattern, timeout = 25000) {
  const end = Date.now() + timeout
  do {
    for (const selector of [
      { pkg, desc: pattern },
      { pkg, text: pattern }
    ]) {
      try {
        await device.wait(selector, { timeout: 650 })
        return selector
      } catch (error) {
        if (error.name !== 'TimeoutError') {
          throw error
        }
      }
    }
  } while (Date.now() < end)
  await device.screenshot({ path: path.join(output, 'last-screen.png') })
  throw new Error('Android did not show ' + pattern)
}

async function capture(device, apk, version, link) {
  const shot = async (name) => {
    await delay(500)
    await device.screenshot({ path: path.join(output, version + '-' + name + '.png') })
  }
  await device.installApk(apk)
  await device.shell('wm dismiss-keyguard')
  await device.shell('logcat -c')
  const launch = await device.shell('am start -W -n ' + pkg + '/.MainActivity')
  console.log(launch.toString())
  await delay(3500)
  if (!(await device.shell('pidof ' + pkg)).toString().trim()) {
    const crash = await device.shell('logcat -d -t 250 AndroidRuntime:E ReactNativeJS:E *:S')
    console.error(
      crash
        .toString()
        .split('\n')
        .filter((line) => /Exception|Error|FATAL|Caused by/.test(line))
        .slice(-12)
        .join('\n')
    )
  }
  await visible(device, /.*Sign in to Unfold projects.*/)
  await shot('start')
  await device.shell("am start -W -a android.intent.action.VIEW -d '" + link + "' -p " + pkg)
  await device.tap(await visible(device, /^Pair$/))
  for (let i = 0; i < 3; i++) {
    const selector = await visible(
      device,
      /^(Use chat|Skip notifications for now|Not now|Back to hosts|Computers|Projects · .*)$/
    )
    const info = await device.info(selector)
    const label = info.desc || info.text
    if (label === 'Back to hosts') {
      await shot('host-warning')
      await device.tap(selector)
      break
    }
    if (!['Use chat', 'Skip notifications for now', 'Not now'].includes(label)) {
      break
    }
    await device.tap(selector)
    await delay(750)
  }
  await visible(device, /^Projects · .*/)
  const project = await visible(device, /^orca.*$/i)
  await delay(1000)
  await shot('feed')
  await device.tap(project)
  await visible(device, /^Live activity$/)
  await visible(device, /[\s\S]*Investigate mobile lag scenario 1[\s\S]*/)
  await shot('activity')
  await device.tap(await visible(device, /^Workspaces$/))
  await visible(device, /.*manta-1.*main.*/)
  await shot('expanded')
}

async function report() {
  const picture = async (file) =>
    '<img alt="' +
    file +
    '" src="data:image/png;base64,' +
    (await readFile(path.join(output, file + '.png'))).toString('base64') +
    '">'
  const sections = []
  for (const [title, left, right] of [
    ['Before pairing', 'before-start', 'after-start'],
    ['Connected feed', 'before-feed', 'after-feed'],
    ['Live activity', 'before-activity', 'after-activity'],
    ['Project workspaces', 'before-expanded', 'after-expanded']
  ]) {
    sections.push(
      '<h2>' +
        title +
        '</h2><section><div>' +
        'Before' +
        (await picture(left)) +
        '</div><div>' +
        'After' +
        (await picture(right)) +
        '</div></section>'
    )
  }
  await writeFile(
    path.join(output, 'index.html'),
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Android review</title><style>body{margin:auto;max-width:900px;padding:20px;font:16px system-ui}section{display:flex;gap:12px}div{flex:1;min-width:0}img{display:block;width:100%;margin-top:10px}</style><h1>Android review</h1>Native emulator screenshots with a synthetic desktop. The test desktop cannot serve the computer screen. The test returns to Home when Android shows the update notice. ' +
      sections.join(''),
    { flag: 'wx' }
  )
}

async function main() {
  if (before === '--check-fixture') {
    await withDesktop(async (link) => {
      const offer = decodePairingOffer(link)
      const socket = new WebSocket(offer.endpoint.replace('10.0.2.2', '127.0.0.1'))
      try {
        await once(socket, 'open', { signal: AbortSignal.timeout(5000) })
        console.log('Mock desktop accepted a local connection.')
      } finally {
        socket.close()
      }
    })
    return
  }
  if (
    !before ||
    !after ||
    !output ||
    !/^emulator-\d+$/.test(serial) ||
    !process.env.UNFOLD_CHECK_AVD_ID ||
    adb('emu', 'avd', 'id').split(/\r?\n/)[0] !== process.env.UNFOLD_CHECK_AVD_ID
  ) {
    throw new Error(
      'Run through pnpm android:check on a clean emulator with two APK paths and a new output directory.'
    )
  }
  if (adb('shell', 'pm', 'list', 'packages', pkg).includes('package:' + pkg)) {
    throw new Error('Use an emulator without Unfold installed.')
  }
  await mkdir(output)
  const devices = await android.devices()
  try {
    const device = devices.find((candidate) => candidate.serial() === serial)
    if (!device) {
      throw new Error('Playwright cannot see the check emulator.')
    }
    device.setDefaultTimeout(60000)
    await device.wait({ clazz: /.+/ })
    await withDesktop((link) => capture(device, before, 'before', link))
    if (adb('emu', 'avd', 'id').split(/\r?\n/)[0] !== process.env.UNFOLD_CHECK_AVD_ID) {
      throw new Error('Review emulator changed.')
    }
    if (adb('uninstall', pkg) !== 'Success') {
      throw new Error('Could not reset the test installation.')
    }
    await withDesktop((link) => capture(device, after, 'after', link))
    await report()
    console.log('Android comparison written.')
  } finally {
    try {
      if (adb('emu', 'avd', 'id').split(/\r?\n/)[0] === process.env.UNFOLD_CHECK_AVD_ID) {
        adb('shell', 'am', 'force-stop', 'com.microsoft.playwright.androiddriver')
      }
    } finally {
      await Promise.all(devices.map((device) => device.close()))
    }
  }
}
await main()

if (before !== '--check-fixture') {
  process.exit(0)
}
