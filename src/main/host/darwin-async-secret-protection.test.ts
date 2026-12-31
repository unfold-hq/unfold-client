import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '#shared/secure-storage/secret-store'
import { createEncryptedAntigravityAccountStore } from '../antigravity/accounts/native-account-store'
import { ElectronSecretStore } from './electron-secret-store'
import { OWN_KEY_FILE } from './own-key-storage'

const folder = vi.hoisted(() => ({ path: '' }))

vi.mock('electron', () => ({ app: { commandLine: { hasSwitch: () => true } }, safeStorage: {} }))
vi.mock('../persistence/loading-store/user-data-path', () => ({
  getCanonicalUserDataPath: () => folder.path
}))

let dir: string | null = null

afterEach(async () => {
  vi.restoreAllMocks()
  _resetSecretStoreForTests()
  if (dir) {
    await rm(dir, { recursive: true, force: true })
  }
})

it('reports a damaged key as unavailable, keeps the vault, and rechecks until it works', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
  const store = new ElectronSecretStore()
  setSecretStore(store)
  dir = await mkdtemp(join(tmpdir(), 'orca-safe-storage-'))
  folder.path = dir
  const keyPath = join(dir, OWN_KEY_FILE)
  const vaultPath = join(dir, 'vault')
  await writeFile(keyPath, 'damaged', { mode: 0o600 })
  await writeFile(vaultPath, 'sealed-accounts', { mode: 0o600 })

  expect(await store.asyncProtection?.isProtectedAsync()).toBe(false)
  await expect(createEncryptedAntigravityAccountStore(vaultPath).read()).rejects.toThrow(
    /^Protected secret storage is unavailable; .*unfold-secret-key\.json.*Restore/
  )
  expect(await readFile(vaultPath, 'utf8')).toBe('sealed-accounts')

  await rm(keyPath)
  expect(await store.asyncProtection?.isProtectedAsync()).toBe(true)
  const sealed = await store.asyncProtection!.sealAsync('accounts')
  expect(await store.asyncProtection?.unsealAsync(sealed)).toBe('accounts')
})
