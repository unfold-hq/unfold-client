import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const NOT_OURS = [
  '.github',
  'Casks',
  'README.md',
  'docs/assets',
  'docs/bug-reproductions',
  'docs/readme',
  'docs/relay-region-correction',
  'docs/site',
  'docs/telemetry'
]

const { values } = parseArgs({
  options: { from: { type: 'string' }, commit: { type: 'string' }, into: { type: 'string' } }
})
if (!values.from || !values.commit || !values.into) {
  console.error('usage: import-upstream.mjs --from <Orca clone> --commit <tag> --into <checkout>')
  process.exit(2)
}
const from = resolve(values.from)
const into = resolve(values.into)
const git = (cwd, args, env = {}) =>
  execFileSync('git', args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024
  })

if (git(into, ['status', '--porcelain']).trim()) {
  console.error(`${into} has uncommitted work`)
  process.exit(1)
}
for (const entry of readdirSync(into).filter(
  (name) => name !== '.git' && name !== 'node_modules'
)) {
  rmSync(join(into, entry), { recursive: true })
}
const scratch = mkdtempSync(join(tmpdir(), 'upstream-index-'))
const index = { GIT_INDEX_FILE: join(scratch, 'index') }
git(from, ['read-tree', values.commit], index)
git(from, ['checkout-index', '--all', '--force', `--prefix=${into}/`], index)
rmSync(scratch, { recursive: true })
for (const path of NOT_OURS) {
  rmSync(join(into, path), { recursive: true, force: true })
}
const imported = git(from, ['ls-tree', '-r', '-z', '--name-only', values.commit])
  .split('\0')
  .filter((path) => path && !NOT_OURS.some((left) => path === left || path.startsWith(`${left}/`)))
const stage = () => {
  git(into, ['add', '--update'])
  execFileSync('git', ['update-index', '--add', '-z', '--stdin'], {
    cwd: into,
    input: imported.join('\0')
  })
}
stage()
execFileSync(process.execPath, [join(import.meta.dirname, 'rename-tree.mjs'), into], {
  stdio: 'inherit'
})
stage()
console.log(`[import-upstream] ${values.commit} is staged in ${into}`)
