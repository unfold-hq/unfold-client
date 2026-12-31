import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { downloadChecked, sevenZip } from './linux-tools.mjs'

const { from, downloads } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'official-app.json'), 'utf8')
)
const ONLY_IN_THE_APPIMAGE = /^(?:AppRun|\.DirIcon|usr|.*\.desktop|.*\.png)$/

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: 'ignore' })
const unzip = async (file, out) => run(await sevenZip(), ['x', '-y', `-o${out}`, file])

const UNPACK = {
  async windows(file, out) {
    const installer = join(out, 'installer')
    await unzip(file, installer)
    await unzip(join(installer, '$PLUGINSDIR', 'app-64.7z'), join(out, 'app'))
    rmSync(installer, { recursive: true })
    return join(out, 'app')
  },
  linux(file, out) {
    chmodSync(file, 0o755)
    run(file, ['--appimage-extract'], out)
    const app = join(out, 'squashfs-root')
    for (const name of readdirSync(app).filter((entry) => ONLY_IN_THE_APPIMAGE.test(entry))) {
      rmSync(join(app, name), { recursive: true })
    }
    return app
  },
  async mac(file, out) {
    await (process.platform === 'darwin' ? run('ditto', ['-x', '-k', file, out]) : unzip(file, out))
    return join(out, 'Orca.app')
  }
}

const { values } = parseArgs({
  options: { for: { type: 'string' }, out: { type: 'string' } }
})
const download = downloads[values.for]
if (!download || !values.out) {
  console.error(
    `usage: fetch-official-app.mjs --for <${Object.keys(downloads).join('|')}> --out <directory>`
  )
  process.exit(2)
}
const out = resolve(values.out)
mkdirSync(out, { recursive: true })
const file = join(out, download.file)
writeFileSync(file, await downloadChecked(`${from}/${download.file}`, download.sha256))
const app = await UNPACK[values.for.split('-')[0]](file, out)
rmSync(file)
console.log(app)
