import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { ownVersion } from './own-version.mjs'

const { GH_TOKEN, GH_REPO } = process.env
const API = `https://api.github.com/repos/${GH_REPO}/releases`
const tag = `v${ownVersion()}`

async function github(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { authorization: `Bearer ${GH_TOKEN}`, ...options.headers }
  })
  if (!response.ok) {
    throw new Error(
      `${options.method ?? 'GET'} ${url}: ${response.status} ${await response.text()}`
    )
  }
  return response.status === 204 ? null : response.json()
}

async function releaseOfThisVersion() {
  const releases = await github(`${API}?per_page=100`)
  const release = releases.find((candidate) => candidate.tag_name === tag)
  if (!release?.draft) {
    throw new Error(`There is no draft release ${tag} in ${GH_REPO}`)
  }
  return release
}

async function addFile(name, bytes) {
  const { upload_url, assets } = await releaseOfThisVersion()
  const earlier = assets.find((asset) => asset.name === name)
  if (earlier) {
    await github(earlier.url, { method: 'DELETE' })
  }
  const { digest } = await github(
    `${upload_url.replace(/\{.*$/, '')}?name=${encodeURIComponent(name)}`,
    { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bytes }
  )
  const sent = `sha256:${createHash('sha256').update(bytes).digest('hex')}`
  if (digest !== sent) {
    throw new Error(`GitHub received ${name} as ${digest}, not as ${sent}`)
  }
  console.log(`${name} ${sent}`)
}

async function publish(expectedEndings) {
  const { url, assets } = await releaseOfThisVersion()
  const missing = expectedEndings.filter(
    (ending) => !assets.some(({ name }) => name.endsWith(ending))
  )
  if (missing.length > 0) {
    throw new Error(`${tag} has no ${missing.join(', ')}`)
  }
  const sums = assets
    .filter(({ name }) => name !== 'SHA256SUMS')
    .map(({ name, digest }) => `${digest.replace('sha256:', '')}  ${name}\n`)
    .toSorted((one, other) => one.slice(66).localeCompare(other.slice(66)))
  await addFile('SHA256SUMS', Buffer.from(sums.join('')))
  const prerelease = tag.includes('-')
  await github(url, {
    method: 'PATCH',
    body: JSON.stringify({ draft: false, prerelease, make_latest: prerelease ? 'false' : 'true' })
  })
  console.log(`${tag} is online`)
}

const [action, ...names] = process.argv.slice(2)
if (action === 'add' && names.length > 0) {
  for (const path of names) {
    await addFile(basename(path), readFileSync(path))
  }
} else if (action === 'publish' && names.length > 0) {
  await publish(names)
} else {
  console.error(
    'usage: release-page.mjs add <file>... | publish <ending of a file it must have>...'
  )
  process.exit(2)
}
