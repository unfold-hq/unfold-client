import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { findAnalyticsHosts, findMakerHosts } from './maker-hosts.mjs'

const root = process.argv[2]
if (!root) {
  console.error('usage: check-no-maker-hosts.mjs <directory>')
  process.exit(2)
}

function readable(path) {
  const bytes = readFileSync(path)
  if (path.endsWith('.br')) {
    return brotliDecompressSync(bytes)
  }
  return path.endsWith('.gz') ? gunzipSync(bytes) : bytes
}

const MARKERS = ['.dev', '.ai', '.com', '.io'].map((ending) => Buffer.from(ending))
const NAMES = ['orca', 'stably', 'posthog', 'sentry'].map((name) => Buffer.from(name))

const mayHoldHost = (bytes) =>
  NAMES.some((name) => bytes.includes(name)) && MARKERS.some((ending) => bytes.includes(ending))

const isWindowsProgram = (bytes) => bytes.subarray(0, 2).toString('latin1') === 'MZ'

function withoutZeros(bytes) {
  const kept = Buffer.allocUnsafe(bytes.length)
  let length = 0
  for (const byte of bytes) {
    kept[length] = byte
    length += byte === 0 ? 0 : 1
  }
  return kept.subarray(0, length)
}

const encodings = (bytes) => (isWindowsProgram(bytes) ? [bytes, withoutZeros(bytes)] : [bytes])

const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) =>
  entry.isFile()
)
if (files.length === 0) {
  console.error(`[maker-hosts] ${root} holds no files, so nothing was checked`)
  process.exit(2)
}

const findings = files.flatMap((entry) => {
  const path = join(entry.parentPath, entry.name)
  return encodings(readable(path))
    .filter(mayHoldHost)
    .map((bytes) => bytes.toString('latin1'))
    .flatMap((text) => [...findMakerHosts(text), ...findAnalyticsHosts(text)])
    .map((found) => `${relative(root, path)}: ${found}`)
})

if (findings.length > 0) {
  console.error(findings.slice(0, 200).join('\n'))
  console.error(`[maker-hosts] ${findings.length} addresses of the makers in ${files.length} files`)
  process.exit(1)
}
console.log(`[maker-hosts] none in ${files.length} files`)
