import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { APP_FILE_NAME } from './app-names.mjs'

const PORT = 9399
const START_LIMIT_MS = 120_000
const THEIR_NAME = /\bOrca\b/

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    app: { type: 'string' },
    picture: { type: 'string' },
    seconds: { type: 'string', default: '45' }
  }
})
if (!values.app || !values.picture) {
  console.error(
    'usage: try-app.mjs --app <executable> --picture <png> [--seconds <n>] [-- <flag>…]'
  )
  process.exit(2)
}

async function firstWindow() {
  const answer = await fetch(`http://127.0.0.1:${PORT}/json/list`).catch(() => null)
  const targets = answer?.ok ? await answer.json() : []
  return targets.find((target) => target.type === 'page')
}

async function connect(address) {
  const socket = new WebSocket(address)
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true })
    socket.addEventListener('error', fail, { once: true })
  })
  let last = 0
  return (method, params = {}) =>
    new Promise((done) => {
      const id = ++last
      const listen = ({ data }) => {
        const message = JSON.parse(data)
        if (message.id === id) {
          socket.removeEventListener('message', listen)
          done(message.result)
        }
      }
      socket.addEventListener('message', listen)
      socket.send(JSON.stringify({ id, method, params }))
    })
}

async function shownText(send) {
  const { result } = await send('Runtime.evaluate', {
    expression: 'document.title + "\\n" + document.body.innerText',
    returnByValue: true
  })
  return result.value ?? ''
}

async function waitFor(read, limit) {
  const end = Date.now() + limit
  while (Date.now() < end) {
    const value = await read()
    if (value) {
      return value
    }
    await pause(1000)
  }
  throw new Error(`Nothing after ${limit / 1000} seconds`)
}

function stop(child) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
  } else {
    process.kill(-child.pid, 'SIGTERM')
  }
}

const profile = mkdtempSync(join(tmpdir(), 'try-app-'))
const child = spawn(
  values.app,
  [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, ...positionals],
  { detached: process.platform !== 'win32', stdio: 'ignore' }
)
let ended = null
child.once('exit', (code, signal) => {
  ended = signal ?? `code ${code}`
})
child.once('error', (error) => {
  ended = error.message
})

try {
  const window = await waitFor(firstWindow, START_LIMIT_MS)
  const send = await connect(window.webSocketDebuggerUrl)
  await waitFor(async () => (await shownText(send)).length > 80, START_LIMIT_MS)
  await pause(Number(values.seconds) * 1000)
  const text = await shownText(send)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(values.picture, Buffer.from(data, 'base64'))
  console.log(text.slice(0, 1200))
  if (ended !== null) {
    throw new Error(`The app ended by itself: ${String(ended)}`)
  }
  if (!text.includes(APP_FILE_NAME) || THEIR_NAME.test(text)) {
    throw new Error(`The start screen should say ${APP_FILE_NAME} and never Orca`)
  }
  console.log(`[try-app] started, stayed up and shows ${APP_FILE_NAME}`)
} finally {
  if (ended === null) {
    stop(child)
  }
}
process.exit()
