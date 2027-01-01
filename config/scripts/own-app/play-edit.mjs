import { openAsBlob } from 'node:fs'
import { phoneAppVersion } from './phone-app-version.cjs'

const {
  PLAY_MODE: mode,
  VERSION: version,
  GITHUB_REF_NAME: branch,
  PLAY_TOKEN: token
} = process.env
const { androidVersionCode } = phoneAppVersion(version)
const alpha = branch === 'development' && version.includes('-alpha.')
const candidate = branch === 'rc' && version.includes('-rc.')
const stable = branch === 'main' && !version.includes('-')
if ((!alpha && !candidate && !stable) || !['validate', 'publish'].includes(mode) || !token) {
  throw new Error('Expected a matching release, Play mode and access token')
}

const root = '/androidpublisher/v3/applications/dev.unfoldhq.remote/edits'
async function request(method, path, body) {
  const bundle = body instanceof Blob
  const response = await fetch(`https://androidpublisher.googleapis.com${path}`, {
    method,
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': bundle ? 'application/octet-stream' : 'application/json'
    },
    body: bundle ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(240000)
  })
  if (!response.ok) {
    throw new Error(`Play rejected ${method} ${path} (HTTP ${response.status})`)
  }
  return response.status === 204 ? null : response.json()
}

const bundle = await openAsBlob(process.argv[2])
const edit = await request('POST', root, {})
const path = `${root}/${encodeURIComponent(edit.id)}`
let committed = false
try {
  const { tracks } = await request('GET', `${path}/tracks`)
  const names = alpha ? ['internal', 'qa'] : candidate ? ['alpha'] : ['production']
  const target = tracks.find(({ track }) => names.includes(track))
  if (!target) {
    throw new Error('Check the release track in Play Console first')
  }
  const { track, releases = [] } = target
  if (
    releases.some(
      (release) =>
        release.status !== 'completed' ||
        release.versionCodes?.some((code) => Number(code) >= androidVersionCode)
    )
  ) {
    throw new Error('Check the existing rollout and version codes in Play Console')
  }
  const uploaded = await request('POST', `/upload${path}/bundles?uploadType=media`, bundle)
  if (uploaded.versionCode !== androidVersionCode) {
    throw new Error('Bundle version does not match the release')
  }
  await request('PUT', `${path}/tracks/${track}`, {
    track,
    releases: [
      {
        name: version,
        status: stable ? 'draft' : 'completed',
        versionCodes: [String(androidVersionCode)]
      }
    ]
  })
  await request('POST', `${path}:validate`)
  if (mode === 'publish') {
    await request('POST', `${path}:commit`)
    committed = true
  }
  console.log(
    `${committed ? (stable ? 'Saved draft' : 'Submitted') : 'Validated'} ${version} for ${track}`
  )
} finally {
  if (!committed) {
    await request('DELETE', path).catch(() =>
      console.warn('Check the uncommitted edit in Play Console')
    )
  }
}
