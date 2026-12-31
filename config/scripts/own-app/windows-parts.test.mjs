import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { NtExecutable, NtExecutableResource, Resource } from 'resedit'
import { describe, expect, it } from 'vitest'
import { brandWindowsExecutable } from './windows-parts.mjs'

const icon = readFileSync(
  join(resolve(import.meta.dirname, '../../..'), 'resources/build/icon.ico')
)
const ENGLISH = { lang: 1033, codepage: 1200 }

function officialExecutable() {
  const executable = NtExecutable.createEmpty(false, false)
  const resources = NtExecutableResource.from(executable)
  const info = Resource.VersionInfo.createEmpty()
  info.setStringValues(ENGLISH, {
    CompanyName: 'Lovecast Inc.',
    ProductName: 'Orca',
    OriginalFilename: 'Orca.exe'
  })
  info.outputToResourceEntries(resources.entries)
  resources.outputResource(executable)
  return Buffer.from(executable.generate())
}

function readVersion(bytes) {
  const { entries } = NtExecutableResource.from(NtExecutable.from(bytes))
  const [info] = Resource.VersionInfo.fromEntries(entries)
  return { names: info.getStringValues(ENGLISH), fixed: info.fixedInfo }
}

describe('brandWindowsExecutable', () => {
  it('names our app and version instead of theirs', () => {
    const { names, fixed } = readVersion(
      brandWindowsExecutable(officialExecutable(), {
        icon,
        version: '0.1.0',
        originalFilename: 'Unfold.exe'
      })
    )

    expect(names).toMatchObject({
      ProductName: 'Unfold Desktop',
      OriginalFilename: 'Unfold.exe',
      FileVersion: '0.1.0.0'
    })
    expect(JSON.stringify(names)).not.toMatch(/Orca|Lovecast/)
    expect(fixed.fileVersionMS).toBe((0 << 16) | 1)
  })
})
