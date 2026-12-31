import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'

// Leading NUL keeps sealed files distinguishable from legacy plaintext credentials.
const MAGIC = Buffer.from([0x00, 0x4f, 0x48, 0x01])
const IV_BYTES = 12
const TAG_BYTES = 16
const HEADER_BYTES = MAGIC.length + IV_BYTES + TAG_BYTES
const KEY_INFO = 'orca-headless-secret-store/v1'

export const ORCAD_MASTER_KEY_BYTES = 32

/** Mix host binding into the key so a copied profile cannot unseal on another host. */
export function deriveOrcadSealingKey(masterKey: Buffer, hostBinding: string): Buffer {
  return Buffer.from(hkdfSync('sha256', masterKey, hostBinding, KEY_INFO, ORCAD_MASTER_KEY_BYTES))
}

/** Detect wrong keys without needing a sealed credential sample. */
export function orcadSealingKeyCheck(key: Buffer): string {
  return createHmac('sha256', key).update('orca-headless-secret-store/check').digest('hex')
}

export function sealOrcadSecret(key: Buffer, plainText: string): Buffer {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(MAGIC)
  const body = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body])
}

export function isOrcadSealed(sealed: Buffer): boolean {
  return sealed.length >= HEADER_BYTES && sealed.subarray(0, MAGIC.length).equals(MAGIC)
}

export function openOrcadSecret(key: Buffer, sealed: Buffer): string {
  if (!isOrcadSealed(sealed)) {
    throw new Error('orcad_secret_not_sealed_by_this_host')
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    sealed.subarray(MAGIC.length, MAGIC.length + IV_BYTES)
  )
  decipher.setAAD(MAGIC)
  decipher.setAuthTag(sealed.subarray(MAGIC.length + IV_BYTES, HEADER_BYTES))
  return Buffer.concat([decipher.update(sealed.subarray(HEADER_BYTES)), decipher.final()]).toString(
    'utf8'
  )
}
