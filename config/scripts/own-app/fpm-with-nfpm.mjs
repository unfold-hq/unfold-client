#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readdirSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob } from 'node:path'
import { parseArgs } from 'node:util'
import { linuxTool } from './linux-tools.mjs'

const text = { type: 'string' }
const list = { type: 'string', multiple: true, default: [] }
const COMPRESSION = 'zstd'
const ONLY_FOR_FPM = {
  source: { ...text, short: 's' },
  force: { type: 'boolean' },
  log: text,
  'deb-compression': text,
  'rpm-compression': text,
  'rpm-os': text,
  'rpm-rpmbuild-define': list
}
const { values: asked, positionals: sources } = parseArgs({
  allowPositionals: true,
  options: {
    ...ONLY_FOR_FPM,
    target: { ...text, short: 't' },
    depends: { ...list, short: 'd' },
    conflicts: list,
    exclude: list,
    'deb-recommends': list,
    'deb-priority': text,
    'after-install': text,
    'after-remove': text,
    architecture: text,
    description: text,
    license: text,
    maintainer: text,
    name: text,
    package: text,
    url: text,
    vendor: text,
    version: text
  }
})

const isExcluded = (path) =>
  asked.exclude.some((pattern) =>
    [pattern, `${pattern}/**`].some((glob) => matchesGlob(path, `/${glob.replace(/^\*\//, '**/')}`))
  )

function installed(source, destination) {
  const stat = lstatSync(source)
  if (stat.isSymbolicLink()) {
    return { src: readlinkSync(source), dst: destination, type: 'symlink' }
  }
  const file_info = { mode: stat.mode & 0o7777 }
  return stat.isDirectory()
    ? { dst: destination, type: 'dir', file_info }
    : { src: source, dst: destination, file_info }
}

function everythingUnder(source, destination) {
  return [
    installed(source, destination),
    ...readdirSync(source, { recursive: true })
      .filter((path) => !isExcluded(join(destination, path)))
      .map((path) => installed(join(source, path), join(destination, path)))
  ]
}

const contents = sources.flatMap((argument) => {
  const split = argument.lastIndexOf('=')
  const [source, destination] = [argument.slice(0, split), argument.slice(split + 1)]
  return source.endsWith('/')
    ? everythingUnder(source, destination)
    : [installed(source, destination)]
})

const work = mkdtempSync(join(tmpdir(), 'nfpm-'))
const config = join(work, 'nfpm.yaml')
const archive = contents.find((entry) => entry.dst.endsWith('/resources/app.asar'))
if (archive && (asked.target === 'deb' || asked.target === 'rpm')) {
  const marker = join(work, 'package-type')
  writeFileSync(marker, asked.target)
  const dst = join(archive.dst, '..', 'package-type')
  const existing = contents.find((entry) => entry.dst === dst)
  if (existing) {
    existing.src = marker
  } else {
    contents.push(installed(marker, dst))
  }
}
writeFileSync(
  config,
  JSON.stringify({
    name: asked.name,
    arch: { x86_64: 'amd64', aarch64: 'arm64' }[asked.architecture] ?? asked.architecture,
    platform: 'linux',
    // Debian and RPM sort a tilde before the corresponding stable version.
    version: asked.version.replace(/[-_](alpha|rc)\./, '~$1.'),
    version_schema: 'none',
    maintainer: asked.maintainer,
    vendor: asked.vendor,
    homepage: asked.url,
    license: asked.license,
    description: asked.description.trim(),
    section: 'default',
    priority: asked['deb-priority'],
    depends: asked.depends,
    recommends: asked['deb-recommends'],
    conflicts: asked.conflicts,
    scripts: { postinstall: asked['after-install'], postremove: asked['after-remove'] },
    deb: { compression: COMPRESSION },
    rpm: { compression: COMPRESSION, group: 'default' },
    disable_globbing: true,
    contents
  })
)
execFileSync(
  await linuxTool('nfpm'),
  ['package', '--config', config, '--packager', asked.target, '--target', asked.package],
  { stdio: 'inherit' }
)
rmSync(work, { recursive: true })
