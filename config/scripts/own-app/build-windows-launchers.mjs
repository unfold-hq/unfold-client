import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../../..')
const CRATE = join(ROOT, 'native', 'windows-cli-launcher')
const BINARIES = ['orca', 'orca-administrator-restart']
const CROSS_TARGET = 'x86_64-pc-windows-gnullvm'
const LINK_LIBRARIES = {
  rust: '1.101.0',
  sha256: '54a03aa8b821b0d0bc4bc826e7e66771483ebaf896fd26d826d67a3bcdfd6006'
}

const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const built = join(CRATE, '.build')
const run = (command, args, env = {}) =>
  execFileSync(command, args, { cwd: CRATE, stdio: 'inherit', env: { ...process.env, ...env } })

async function fetchLinkLibraries() {
  const name = `rust-mingw-${LINK_LIBRARIES.rust}-${CROSS_TARGET}`
  const folder = join(built, name)
  const libraries = join(folder, 'rust-mingw/lib/rustlib', CROSS_TARGET, 'lib/self-contained')
  if (existsSync(libraries)) {
    return libraries
  }
  const response = await fetch(`https://static.rust-lang.org/dist/${name}.tar.xz`)
  if (!response.ok) {
    throw new Error(`${name}: ${response.status}`)
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  if (sha256 !== LINK_LIBRARIES.sha256) {
    throw new Error(`${name} is ${sha256}, not the recorded ${LINK_LIBRARIES.sha256}`)
  }
  const archive = `${folder}.tar.xz`
  writeFileSync(archive, bytes)
  run('tar', ['-xJf', archive, '-C', built])
  rmSync(archive)
  return libraries
}

function newestLlvmTools() {
  const folder = execFileSync('llvm-config', ['--bindir'], { encoding: 'utf8' }).trim()
  return `${folder}:${process.env.PATH}`
}

async function crossBuild() {
  const flags = [
    'linker=clang',
    'link-self-contained=yes',
    'link-arg=--target=x86_64-w64-mingw32',
    'link-arg=-fuse-ld=lld',
    'link-arg=-nodefaultlibs',
    `link-arg=-L${await fetchLinkLibraries()}`,
    'link-arg=-lunwind'
  ]
  return {
    target: CROSS_TARGET,
    env: {
      PATH: newestLlvmTools(),
      CARGO_ENCODED_RUSTFLAGS: flags.flatMap((flag) => ['-C', flag]).join('\x1f')
    }
  }
}

mkdirSync(built, { recursive: true })
const { target, env } =
  process.platform === 'win32' ? { target: 'x86_64-pc-windows-msvc', env: {} } : await crossBuild()

run('rustup', ['target', 'add', target])
for (const binary of BINARIES) {
  run('cargo', ['build', '--release', '--locked', '--target', target, '--bin', binary], {
    ...env,
    ORCA_LAUNCHER_VERSION: version,
    ORCA_LAUNCHER_ICON: join(ROOT, 'resources', 'build', 'icon.ico'),
    ORCA_LAUNCHER_FILENAME: `${binary}.exe`
  })
  copyFileSync(
    join(CRATE, 'target', target, 'release', `${binary}.exe`),
    join(built, `${binary}.exe`)
  )
}
console.log(`[windows-launchers] built ${BINARIES.join(' and ')} ${version}`)
