import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { MAC_PART_RENAMES, filesUnder, renamedMacPath, signingOrder } from './mac-parts.mjs'

const ARCHIVE = 'Contents/Resources/app.asar'
const MOST_CHANGED_BYTES = 64 * 1024

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const isLink = (file) => lstatSync(file).isSymbolicLink()

function isSame(one, other) {
  if (isLink(one) || isLink(other)) {
    return isLink(one) && isLink(other) && readlinkSync(one) === readlinkSync(other)
  }
  return readFileSync(one).equals(readFileSync(other))
}

function changedBytes(one, other) {
  const before = readFileSync(one)
  const after = readFileSync(other)
  if (before.length !== after.length) {
    return null
  }
  const runs = []
  let total = 0
  for (let at = 0; at < after.length; at += 1) {
    if (before[at] === after[at]) {
      continue
    }
    const start = at
    while (at < after.length && before[at] !== after[at]) {
      at += 1
    }
    total += at - start
    if (total > MOST_CHANGED_BYTES) {
      return null
    }
    runs.push([start, after.subarray(start, at).toString('hex')])
  }
  return runs
}

const lines = (rows) => rows.map((row) => `${[row].flat().join('\t')}\n`).join('')

const { values } = parseArgs({
  options: { official: { type: 'string' }, ours: { type: 'string' }, out: { type: 'string' } }
})
if (!values.official || !values.ours || !values.out) {
  console.error(
    'usage: write-patch.mjs --official <Orca.app> --ours <Unfold.app> --out <new directory>'
  )
  process.exit(2)
}
const official = resolve(values.official)
const ours = resolve(values.ours)
const out = resolve(values.out)
if (existsSync(out)) {
  console.error(`${out} already exists.`)
  process.exit(1)
}
const before = new Map(filesUnder(official).map((path) => [renamedMacPath(path), path]))
const after = filesUnder(ours)
const kept = new Set(after)

const removed = [...before.keys()].filter((path) => !kept.has(path)).toSorted()
const written = []
const changed = []
for (const path of after) {
  const theirs = before.has(path) ? join(official, before.get(path)) : null
  if (theirs && isSame(theirs, join(ours, path))) {
    continue
  }
  const runs = theirs && path !== ARCHIVE ? changedBytes(theirs, join(ours, path)) : null
  if (runs) {
    changed.push(...runs.map(([offset, hex]) => [offset, hex, path]))
  } else {
    written.push(path)
  }
}

mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'renamed.txt'), lines(MAC_PART_RENAMES))
writeFileSync(join(out, 'removed.txt'), lines(removed))
writeFileSync(join(out, 'written.txt'), lines(written))
writeFileSync(join(out, 'changed-bytes.txt'), lines(changed))
writeFileSync(join(out, 'sign.txt'), lines(signingOrder(ours)))
execFileSync(
  'tar',
  [
    '--owner=0',
    '--group=0',
    '-cJf',
    join(out, 'written.tar.xz'),
    '-C',
    ours,
    '-T',
    join(out, 'written.txt')
  ],
  { env: { ...process.env, XZ_OPT: '-T0' } }
)
writeFileSync(join(out, 'official-archive.sha256'), `${sha256(join(official, ARCHIVE))}\n`)
writeFileSync(
  join(out, 'our-files.sha256'),
  after
    .filter((path) => !isLink(join(ours, path)))
    .map((path) => `${sha256(join(ours, path))}  ${path}\n`)
    .join('')
)
copyFileSync(join(import.meta.dirname, 'apply-patch.sh'), join(out, 'apply-patch.sh'))
console.log(
  `[write-patch] ${written.length} files written, ${changed.length} places changed in place, ${removed.length} removed, in ${out}`
)
