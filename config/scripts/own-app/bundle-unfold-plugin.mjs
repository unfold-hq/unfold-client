import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const require = createRequire(import.meta.url)
const {
  hashPackagedPluginTree
} = require('../desktop-distribution/runtime-verification/verify-packaged-plugin-resources.cjs')

const PLUGIN_KEY = 'unfold-hq.unfold'
const APP = resolve(import.meta.dirname, '../../..')
const LAUNCH = join(APP, 'resources/plugins/launch')
const CONTRACT = join(APP, 'src/shared/unfold/unfold-contract.ts')
const INDEX = join(LAUNCH, 'bundled-plugins.json')

const { values } = parseArgs({
  options: { from: { type: 'string' }, catalog: { type: 'string', default: 'HEAD' } }
})
if (!values.from) {
  throw new Error('Usage: bundle-unfold-plugin.mjs --from <Unfold clone> [--catalog <commit>]')
}

const git = (...args) =>
  execFileSync('git', ['-C', values.from, ...args], { maxBuffer: 64 * 1024 * 1024 })

const catalog = JSON.parse(git('show', `${values.catalog}:orca-catalog.json`).toString())
const { source, releases } = catalog.plugins.find(({ id }) => id === PLUGIN_KEY)
const [newest] = releases

const target = join(LAUNCH, PLUGIN_KEY)
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
execFileSync('tar', ['-x', '-C', target], {
  input: git('archive', '--format=tar', `${newest.commit}:${source.path}`)
})

const contentHash = hashPackagedPluginTree(target)
if (contentHash !== newest.contentHash) {
  throw new Error(`Version ${newest.version} is not what Unfold's catalogue describes`)
}

copyFileSync(join(target, 'src/contract.ts'), CONTRACT)
execFileSync(process.execPath, [join(APP, 'node_modules/oxfmt/bin/oxfmt'), CONTRACT])

const index = JSON.parse(readFileSync(INDEX, 'utf8'))
const others = index.plugins.filter(({ pluginKey }) => pluginKey !== PLUGIN_KEY)
const plugins = [{ pluginKey: PLUGIN_KEY, path: PLUGIN_KEY, contentHash }, ...others]
writeFileSync(INDEX, `${JSON.stringify({ ...index, plugins }, null, 2)}\n`)
console.log(`Unfold's plugin ${newest.version} goes with the app`)
