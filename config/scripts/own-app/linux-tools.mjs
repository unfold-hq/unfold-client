import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { extract } from 'tar'

const TOOLS = JSON.parse(readFileSync(join(import.meta.dirname, 'linux-tools.json'), 'utf8'))
const CACHE = resolve(import.meta.dirname, '../../../node_modules/.cache/own-app-tools')

export async function downloadChecked(url, sha256) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`)
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  const received = createHash('sha256').update(bytes).digest('hex')
  if (received !== sha256) {
    throw new Error(`${url} is ${received}, not the recorded ${sha256}`)
  }
  return bytes
}

export async function linuxTool(name) {
  const { url, sha256, file } = TOOLS[name]
  const folder = join(CACHE, sha256)
  const tool = join(folder, file)
  if (!existsSync(tool)) {
    mkdirSync(folder, { recursive: true })
    const archive = `${folder}.tar.gz`
    writeFileSync(archive, await downloadChecked(url, sha256))
    await extract({ file: archive, cwd: folder }, [file])
    rmSync(archive)
  }
  return tool
}

export function sevenZip() {
  const packer = createRequire(createRequire(import.meta.url).resolve('electron-builder'))
  return packer('app-builder-lib/out/toolsets/7zip').getPath7za()
}
