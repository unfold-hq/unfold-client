import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { sevenZip } from './linux-tools.mjs'
import { ownVersion } from './own-version.mjs'

const { values } = parseArgs({ options: { app: { type: 'string' }, out: { type: 'string' } } })
if (!values.app || !values.out) {
  console.error('usage: make-mac-zip.mjs --app <Unfold.app> --out <directory>')
  process.exit(2)
}
const zip = join(resolve(values.out), `Unfold-Desktop-${ownVersion()}-mac-arm64.zip`)
mkdirSync(dirname(zip), { recursive: true })
rmSync(zip, { force: true })
const keepLinksAsLinks = '-snl'
execFileSync(await sevenZip(), ['a', '-tzip', keepLinksAsLinks, zip, basename(values.app)], {
  cwd: dirname(resolve(values.app)),
  stdio: 'ignore'
})
console.log(zip)
