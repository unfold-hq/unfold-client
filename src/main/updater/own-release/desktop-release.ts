import { createHash } from 'node:crypto'
import { runProcess } from '@orca/process-host'
import { access, mkdir, mkdtemp, open, readFile, stat, readdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { app } from 'electron'
import { gt, valid, prerelease } from 'semver'
import { PROTOCOL_VERSION } from '../../daemon/protocol/daemon-protocol-version'
import { rm } from '../../filesystem/asar-transparent-fs'
import { mainSessionFetch } from '../../network/main-session-fetch'

async function run(program: string, args: string[], options = { timeout: 15000 }) {
  const result = await runProcess({
    program,
    args,
    timeoutMs: options.timeout,
    maxOutputBytes: 1024 * 1024,
    killOnOutputLimit: true
  })
  if (result.code !== 0 || result.timedOut || result.outputTruncated) {
    throw new Error(`${program} failed to prepare the update`)
  }
  return result
}
const repo = 'unfold-hq/unfold-client'
export const installedMacApp = '/Applications/Unfold.app'
type Release = {
  published_at?: string | null
  draft: boolean
  tag_name: string
  assets: { name: string; digest: string; state: string; size: number }[]
}
export type Target = 'mac-arm64.zip' | 'windows.exe' | 'linux.AppImage' | 'linux.deb' | 'linux.rpm'
export type Asset = { version: string; url: string; hash: string; size: number }

export function latestRelease(
  releases: Release[],
  current: string,
  target: Target = 'mac-arm64.zip',
  delayDays = 0
): Asset | undefined {
  let best: Asset | undefined
  for (const release of releases) {
    const tag = release.tag_name
    if (release.draft !== false || !/^v\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/.test(tag)) {
      continue
    }
    if (
      delayDays > 0 &&
      !(Date.parse(release.published_at ?? '') <= Date.now() - delayDays * 86400000)
    ) {
      continue
    }
    const version = tag.slice(1)
    if (
      !valid(version) ||
      prerelease(current)?.[0] !== prerelease(version)?.[0] ||
      !gt(version, best?.version ?? current)
    ) {
      continue
    }
    const name = `Unfold-Desktop-${version}-${target}`
    const asset = release.assets.find((item) => item.name === name && item.state === 'uploaded')
    if (
      !asset ||
      !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
      !(asset.size > 0 && asset.size < 1024 ** 3)
    ) {
      continue
    }
    best = {
      version,
      url: `https://github.com/${repo}/releases/download/${tag}/${name}`,
      hash: asset.digest.slice(7),
      size: asset.size
    }
  }
  return best
}

export async function publishedRelease(current: string, target: Target, delayDays: number) {
  const response = await mainSessionFetch(
    `https://api.github.com/repos/${repo}/releases?per_page=100`,
    {
      signal: AbortSignal.timeout(15000)
    }
  )
  if (!response.ok) {
    throw new Error(`Release check failed: ${response.status}`)
  }
  const releases = z.array(
    z.object({
      published_at: z.string().nullish(),
      draft: z.boolean(),
      tag_name: z.string(),
      assets: z.array(
        z.object({
          name: z.string(),
          digest: z
            .string()
            .nullish()
            .transform((value) => value ?? ''),
          state: z.string(),
          size: z.number()
        })
      )
    })
  )
  return latestRelease(releases.parse(await response.json()), current, target, delayDays)
}

async function download(asset: Asset, archive: string) {
  const response = await mainSessionFetch(asset.url, { signal: AbortSignal.timeout(1200000) })
  if (!response.ok || !response.body) {
    throw new Error(`Download failed: ${response.status}`)
  }
  const file = await open(archive, 'wx', 0o600)
  const hash = createHash('sha256')
  let size = 0
  try {
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      size += value.length
      if (size > asset.size) {
        await reader.cancel()
        throw new Error('Oversized update')
      }
      hash.update(value)
      await file.writeFile(value)
    }
  } finally {
    await file.close()
  }
  if (size !== asset.size || hash.digest('hex') !== asset.hash) {
    throw new Error('Update checksum mismatch')
  }
}

async function verify(bundle: string, version: string) {
  const contents = join(bundle, 'Contents')
  const metadata = JSON.parse(
    await readFile(join(contents, 'Resources/orca-local-build.json'), 'utf8')
  )
  if (metadata.daemonProtocolVersion !== PROTOCOL_VERSION) {
    throw new Error('Terminal protocol changed')
  }
  for (const [key, expected] of Object.entries({
    CFBundleIdentifier: 'dev.unfoldhq.desk',
    CFBundleShortVersionString: version,
    CFBundleExecutable: 'Unfold'
  })) {
    const result = await run('/usr/bin/plutil', [
      '-extract',
      key,
      'raw',
      join(contents, 'Info.plist')
    ])
    if (result.stdout.trim() !== expected) {
      throw new Error(`Unexpected ${key}`)
    }
  }
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { timeout: 180000 })
}

export async function discardUpdateFiles(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true })
  } catch (error) {
    console.warn('[own-release] Could not remove temporary update files', error)
  }
}

export async function stageMacRelease(asset: Asset, mayPrepare: () => boolean) {
  await access('/Applications', constants.W_OK)
  const cache = join(app.getPath('userData'), 'mac-releases')
  await mkdir(cache, { recursive: true, mode: 0o700 })
  const original = await stat(installedMacApp)
  if (original.dev !== (await stat(cache)).dev) {
    throw new Error('Update requires the same volume')
  }
  const archive = join(cache, `${asset.hash}.zip`)
  await cacheDownload(asset, archive)
  if (!mayPrepare()) {
    return null
  }
  const folder = await mkdtemp(join(cache, 'stage-'))
  const bundle = join(folder, 'Unfold.app')
  try {
    await run('/usr/bin/ditto', ['-x', '-k', archive, folder], { timeout: 180000 })
    await verify(bundle, asset.version)
    for (const name of await readdir(cache)) {
      const path = join(cache, name)
      if (
        path !== folder &&
        path !== archive &&
        /^(?:stage-[A-Za-z0-9]{6}|[a-f0-9]{64}\.zip)$/.test(name)
      ) {
        await discardUpdateFiles(path)
      }
    }
    return { folder, bundle, archive, inode: original.ino }
  } catch (error) {
    await discardUpdateFiles(folder)
    throw error
  }
}

export async function cacheDownload(asset: Asset, archive: string) {
  if (await stat(archive).catch(() => null)) {
    const file = await open(archive, 'r')
    const hash = createHash('sha256')
    for await (const chunk of file.createReadStream()) {
      hash.update(chunk)
    }
    if (hash.digest('hex') !== asset.hash) {
      await rm(archive)
    }
  }
  if (!(await stat(archive).catch(() => null))) {
    await download(asset, archive).catch(async (error) => {
      await rm(archive, { force: true })
      throw error
    })
  }
}
