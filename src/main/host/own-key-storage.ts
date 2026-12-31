import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import {
  decodeMasterKey,
  publishRecordExclusively,
  readStoredRecord,
  type StoredKeyState
} from '../orcad/credentials/orcad-secret-key-record'
import {
  deriveOrcadSealingKey,
  isOrcadSealed,
  openOrcadSecret,
  ORCAD_MASTER_KEY_BYTES,
  orcadSealingKeyCheck,
  sealOrcadSecret
} from '../orcad/credentials/orcad-secret-sealing'

export const OWN_KEY_FILE = 'unfold-secret-key.json'

const NO_HOST_BINDING = ''

let loaded: { path: string; key: Buffer } | null = null

/** macOS ties a keychain item to one signed build, so every ad hoc signed release would ask for the login password. */
export function keepsOwnKey(): boolean {
  return process.platform === 'darwin'
}

function ownKeyPath(): string {
  return join(getCanonicalUserDataPath(), OWN_KEY_FILE)
}

function newRecord(): StoredKeyState {
  const master = randomBytes(ORCAD_MASTER_KEY_BYTES)
  return {
    version: 1,
    backend: 'host-file',
    key: master.toString('base64'),
    hostBound: false,
    check: orcadSealingKeyCheck(deriveOrcadSealingKey(master, NO_HOST_BINDING))
  }
}

function openRecord(path: string, record: StoredKeyState): Buffer {
  const master = record.backend === 'host-file' ? decodeMasterKey(record.key) : null
  const key = master && deriveOrcadSealingKey(master, NO_HOST_BINDING)
  if (!key || orcadSealingKeyCheck(key) !== record.check) {
    throw new Error(`secrets_unavailable: the key record ${path} is damaged`)
  }
  return key
}

function readOrCreateKey(path: string): Buffer {
  const found = readStoredRecord(path)
  if (found.kind === 'record') {
    return openRecord(path, found.stored)
  }
  if (found.kind === 'unreadable') {
    throw new Error(`secrets_unavailable: ${found.reason}`)
  }
  const fresh = newRecord()
  const outcome = publishRecordExclusively(path, fresh)
  if (outcome === 'published') {
    return openRecord(path, fresh)
  }
  const winner = readStoredRecord(path)
  if (outcome === 'exists' && winner.kind === 'record') {
    return openRecord(path, winner.stored)
  }
  throw new Error(`secrets_unavailable: ${outcome}`)
}

function ownKey(): Buffer {
  const path = ownKeyPath()
  if (loaded?.path !== path) {
    loaded = { path, key: readOrCreateKey(path) }
  }
  return loaded.key
}

/** True for what an earlier version sealed with the macOS keychain, which this app no longer opens. */
export function leftInKeychain(cipher: Buffer): boolean {
  return keepsOwnKey() && !isOrcadSealed(cipher)
}

export function describeOwnKeyWarning(): string {
  return `Unfold seals secrets with its own key in ${ownKeyPath()}. Anyone who can read this account's files, or a backup of them, can unseal them.`
}

export function describeOwnKeyRefusal(): string {
  try {
    ownKey()
    return 'Unfold could not use its own key.'
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return `Unfold could not use its own key (${reason}). Restore ${ownKeyPath()} from a backup, or remove it to start over and sign in again.`
  }
}

/** The part of Electron's `safeStorage` this app uses, sealed with a key file only this user can read. */
export const ownKeyStorage = {
  isEncryptionAvailable(): boolean {
    try {
      return ownKey().length > 0
    } catch {
      return false
    }
  },
  async isAsyncEncryptionAvailable(): Promise<boolean> {
    return ownKeyStorage.isEncryptionAvailable()
  },
  encryptString(plainText: string): Buffer {
    return sealOrcadSecret(ownKey(), plainText)
  },
  async encryptStringAsync(plainText: string): Promise<Buffer> {
    return ownKeyStorage.encryptString(plainText)
  },
  decryptString(cipher: Buffer): string {
    return openOrcadSecret(ownKey(), cipher)
  },
  async decryptStringAsync(cipher: Buffer): Promise<{ result: string; shouldReEncrypt: boolean }> {
    return { result: ownKeyStorage.decryptString(cipher), shouldReEncrypt: false }
  }
}
