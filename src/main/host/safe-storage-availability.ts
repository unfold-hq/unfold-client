import { safeStorage as electronSafeStorage } from 'electron'
import { keepsOwnKey, ownKeyStorage } from './own-key-storage'

type SafeStorage = Pick<
  typeof electronSafeStorage,
  | 'isEncryptionAvailable'
  | 'encryptString'
  | 'decryptString'
  | 'isAsyncEncryptionAvailable'
  | 'encryptStringAsync'
  | 'decryptStringAsync'
>

function storage(): SafeStorage {
  return keepsOwnKey() ? ownKeyStorage : electronSafeStorage
}

let withheldReason: string | null = null

/** Withhold synchronous safeStorage calls after a probe finds an unreachable keychain, avoiding headless prompt hangs. */
export function withholdSafeStorage(reason: string): void {
  withheldReason ??= reason
}

export function safeStorageWithheldReason(): string | null {
  return withheldReason
}

export class SafeStorageWithheldError extends Error {
  constructor(reason: string) {
    super(`secrets_unavailable: ${reason}`)
    this.name = 'SafeStorageWithheldError'
  }
}

/** Electron's `safeStorage`, or our own key on macOS, behind the run-wide withhold; use this, never `electron.safeStorage`. */
export const guardedSafeStorage = {
  isEncryptionAvailable(): boolean {
    return withheldReason === null && storage().isEncryptionAvailable()
  },
  async isAsyncEncryptionAvailable(): Promise<boolean> {
    if (withheldReason !== null) {
      return false
    }
    return typeof storage().isAsyncEncryptionAvailable === 'function'
      ? await storage().isAsyncEncryptionAvailable()
      : storage().isEncryptionAvailable()
  },
  encryptString(plainText: string): Buffer {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    return storage().encryptString(plainText)
  },
  async encryptStringAsync(plainText: string): Promise<Buffer> {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    return typeof storage().encryptStringAsync === 'function'
      ? await storage().encryptStringAsync(plainText)
      : storage().encryptString(plainText)
  },
  decryptString(cipher: Buffer): string {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    return storage().decryptString(cipher)
  },
  async decryptStringAsync(cipher: Buffer): Promise<{ result: string; shouldReEncrypt: boolean }> {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    if (typeof storage().decryptStringAsync === 'function') {
      return await storage().decryptStringAsync(cipher)
    }
    return { result: storage().decryptString(cipher), shouldReEncrypt: false }
  },
  async isStrictAsyncEncryptionAvailable(): Promise<boolean> {
    if (
      withheldReason !== null ||
      typeof storage().isAsyncEncryptionAvailable !== 'function' ||
      typeof storage().encryptStringAsync !== 'function' ||
      typeof storage().decryptStringAsync !== 'function'
    ) {
      return false
    }
    return await storage().isAsyncEncryptionAvailable()
  },
  async encryptStringStrictAsync(plainText: string): Promise<Buffer> {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    if (typeof storage().encryptStringAsync !== 'function') {
      throw new Error('secrets_unavailable: async encryption is unavailable')
    }
    return await storage().encryptStringAsync(plainText)
  },
  async decryptStringStrictAsync(
    cipher: Buffer
  ): Promise<{ result: string; shouldReEncrypt: boolean }> {
    if (withheldReason !== null) {
      throw new SafeStorageWithheldError(withheldReason)
    }
    if (typeof storage().decryptStringAsync !== 'function') {
      throw new Error('secrets_unavailable: async decryption is unavailable')
    }
    return await storage().decryptStringAsync(cipher)
  }
}
