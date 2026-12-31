import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { replaceUpstreamNames } from './app-names.mjs'
import { replaceMakerHosts } from './maker-hosts.mjs'

const KEPT_AS_PUBLISHED =
  /(?:^|\/)(?:LICENSE|LICENCE|NOTICE|COPYING)|(?:^|\/)pnpm-lock\.yaml$|^config\/pnpmfile\.cjs$|^(?:config|mobile)\/patches\/|^config\/scripts\/own-app\/|^resources\/(?:licenses|plugins\/launch)\/|^src\/packages\/xterm\//

const MAY_NAME_UPSTREAM = /orca|stably/i

const [target = '.', ...named] = process.argv.slice(2)
const directory = resolve(target)
const trackedFiles = () =>
  execFileSync('git', ['ls-files', '-z'], {
    cwd: directory,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  }).split('\0')
const files = (named.length > 0 ? named : trackedFiles()).filter(
  (file) => file && !KEPT_AS_PUBLISHED.test(file)
)

let renamed = 0
for (const file of files) {
  const path = join(directory, file)
  if (!lstatSync(path).isFile()) {
    continue
  }
  const bytes = readFileSync(path)
  if (bytes.includes(0)) {
    continue
  }
  const before = bytes.toString('utf8')
  if (!MAY_NAME_UPSTREAM.test(before)) {
    continue
  }
  const after = replaceUpstreamNames(replaceMakerHosts(before))
  if (after !== before) {
    writeFileSync(path, after)
    renamed += 1
  }
}
console.log(`[rename-tree] changed ${renamed} of ${files.length} files`)
