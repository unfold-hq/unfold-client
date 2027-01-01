import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { downloadChecked, linuxTool, sevenZip } from './linux-tools.mjs'

const COMMAND_LINE_TOOLS = JSON.parse(
  readFileSync(join(import.meta.dirname, 'android-tools.json'), 'utf8')
)
const { values } = parseArgs({
  options: { out: { type: 'string' }, memory: { type: 'string', default: '3g' } }
})
if (!values.out) {
  console.error('usage: android-tools.mjs --out <directory> [--memory 3g]')
  process.exit(2)
}
const out = resolve(values.out)
const sdk = join(out, 'sdk')
const gradleHome = join(out, 'gradle')
mkdirSync(sdk, { recursive: true })
mkdirSync(gradleHome, { recursive: true })

const [jdk21, jdk17] = await Promise.all([linuxTool('jdk21'), linuxTool('jdk17')])
const environment = {
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  ANDROID_USER_HOME: join(out, 'user'),
  GRADLE_USER_HOME: gradleHome,
  JAVA_HOME: jdk21,
  JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS ?? ''} -Duser.home=${homedir()}`.trim()
}

const archive = join(out, 'command-line-tools.zip')
writeFileSync(archive, await downloadChecked(COMMAND_LINE_TOOLS.url, COMMAND_LINE_TOOLS.sha256))
execFileSync(await sevenZip(), ['x', '-y', `-o${out}`, archive], { stdio: 'ignore' })
rmSync(archive)
const programs = join(out, 'cmdline-tools', 'bin')
for (const name of readdirSync(programs)) {
  chmodSync(join(programs, name), 0o755)
}
execFileSync(
  join(programs, 'sdkmanager'),
  [`--sdk_root=${sdk}`, '--install', ...COMMAND_LINE_TOOLS.packages],
  {
    env: { ...process.env, ...environment },
    input: 'y\n'.repeat(100),
    stdio: ['pipe', 'ignore', 'inherit']
  }
)
writeFileSync(
  join(gradleHome, 'gradle.properties'),
  [
    `org.gradle.jvmargs=-Xmx${values.memory} -XX:MaxMetaspaceSize=1g`,
    'org.gradle.workers.max=3',
    'org.gradle.java.installations.auto-download=false',
    `org.gradle.java.installations.paths=${jdk17},${jdk21}`,
    ''
  ].join('\n')
)
const lines = Object.entries(environment).map(([name, value]) => `${name}=${value}\n`)
if (process.env.GITHUB_ENV) {
  appendFileSync(process.env.GITHUB_ENV, lines.join(''))
}
process.stdout.write(lines.join(''))
