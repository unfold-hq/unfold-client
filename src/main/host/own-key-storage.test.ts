import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const folder = vi.hoisted(() => ({ path: '' }))
const electron = vi.hoisted(() => {
  const asksForThePassword = (): never => {
    throw new Error('macOS asked for the login password')
  }
  return {
    asksForThePassword,
    switches: new Set<string>(),
    appendSwitch(name: string) {
      electron.switches.add(name)
    }
  }
})

vi.mock('electron', () => ({
  app: {
    commandLine: {
      appendSwitch: electron.appendSwitch,
      hasSwitch: (name: string) => electron.switches.has(name)
    }
  },
  safeStorage: {
    isEncryptionAvailable: electron.asksForThePassword,
    encryptString: electron.asksForThePassword,
    decryptString: electron.asksForThePassword,
    isAsyncEncryptionAvailable: electron.asksForThePassword,
    encryptStringAsync: electron.asksForThePassword,
    decryptStringAsync: electron.asksForThePassword
  }
}))

vi.mock('../persistence/loading-store/user-data-path', () => ({
  getCanonicalUserDataPath: () => folder.path
}))

async function startApp() {
  vi.resetModules()
  const { ElectronSecretStore } = await import('./electron-secret-store')
  const { createDesktopSecretsHost } = await import('./desktop-secrets-host')
  const { OWN_KEY_FILE, prepareOwnKey } = await import('./own-key-storage')
  const { keepChromiumOffMacosKeychain } =
    await import('../startup/chromium-policy/no-macos-keychain')
  const { PluginSecretsStore, pluginSecretsProtection } =
    await import('../plugins/storage/plugin-secrets-store')
  const { UNSCOPED_PLUGIN_HOST_CALL } =
    await import('../plugins/workers/host-api/plugin-host-call-scope')
  const { setSecretStore } = await import('#shared/secure-storage/secret-store')
  setSecretStore(new ElectronSecretStore())
  keepChromiumOffMacosKeychain()
  await prepareOwnKey()
  return {
    store: new ElectronSecretStore(),
    host: createDesktopSecretsHost(),
    pluginSecretsProtection,
    plugin: new PluginSecretsStore(
      join(folder.path, 'plugins'),
      'acme.demo',
      UNSCOPED_PLUGIN_HOST_CALL
    ),
    keyFile: join(folder.path, OWN_KEY_FILE)
  }
}

beforeEach(async () => {
  folder.path = await mkdtemp(join(tmpdir(), 'unfold-own-key-'))
  electron.switches.clear()
  vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
})

afterEach(async () => {
  vi.restoreAllMocks()
  await rm(folder.path, { recursive: true, force: true })
})

it('keeps secrets across starts on a Mac without touching the keychain', async () => {
  const first = await startApp()
  const sealed = first.store.encryptString('token')
  expect(sealed.toString('latin1')).not.toContain('token')
  expect(await first.plugin.set('credential', 'signed in')).toEqual({ ok: true, value: true })
  expect((await stat(first.keyFile)).mode & 0o777).toBe(0o600)

  const second = await startApp()
  expect(second.store.decryptString(sealed)).toBe('token')
  expect(await second.store.asyncProtection?.unsealAsync(sealed)).toBe('token')
  expect(second.pluginSecretsProtection()).toBe('host-key')
  expect(await second.plugin.get('credential')).toEqual({ ok: true, value: 'signed in' })
})

it('tells Chromium to stay off the keychain and still counts as real protection', async () => {
  const { store, host } = await startApp()
  expect(electron.switches).toContain('use-mock-keychain')
  expect(store.mockKeychain()).toBe(false)
  expect(store.describeSealing().kind).toBe('host-key')
  expect(await host.status()).toMatchObject({
    encryptionAvailable: true,
    electronSyncAvailable: true,
    protectionGap: null,
    mockKeychain: false,
    sealing: { kind: 'host-key' }
  })
  const { ciphertext } = await host.seal({ plaintext: 'token', format: 'electron-sync' })
  expect(await host.unseal({ ciphertext })).toMatchObject({ plaintext: 'token' })
})

it('reads a sign-in that an earlier version left in the keychain as signed out', async () => {
  const { plugin } = await startApp()
  await plugin.set('other', 'kept')
  const vault = join(folder.path, 'plugins', 'acme.demo', 'secrets.json.enc')
  const held = JSON.parse(await readFile(vault, 'utf8'))
  held.ciphertexts.credential = Buffer.from('v10sealed by the keychain').toString('base64')
  await writeFile(vault, JSON.stringify(held))

  const { plugin: next } = await startApp()
  expect(await next.get('credential')).toEqual({ ok: true, value: null })
  expect(await next.set('credential', 'signed in again')).toEqual({ ok: true, value: true })
  expect(await next.get('credential')).toEqual({ ok: true, value: 'signed in again' })
  expect(await next.get('other')).toEqual({ ok: true, value: 'kept' })
})

it('refuses a damaged key instead of making a new one over it', async () => {
  const { keyFile } = await startApp()
  await writeFile(keyFile, '{"version":1', { mode: 0o600 })
  const { store } = await startApp()
  expect(store.isEncryptionAvailable()).toBe(false)
  expect(store.describeSealing()).toMatchObject({
    kind: 'none',
    reason: expect.stringContaining(keyFile)
  })
  expect(await readFile(keyFile, 'utf8')).toBe('{"version":1')
})

it('leaves other systems on their own keyring', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  const { store } = await startApp()
  expect(electron.switches.size).toBe(0)
  expect(() => store.encryptString('token')).toThrow('macOS asked for the login password')
})
