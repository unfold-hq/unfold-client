import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { encodePairingOffer } from '../../../src/shared/remote-runtime/pairing/pairing'
import { decodePairingUrl, parsePairingCode } from './pairing'

const NOW = Date.UTC(2026, 11, 30)

const LOCAL_OFFER = {
  v: 2 as const,
  endpoint: 'ws://192.168.1.20:6768',
  deviceToken: 'device-token',
  publicKeyB64: btoa('\0'.repeat(32)),
  pairedDeviceId: 'phone-1',
  scope: 'mobile' as const
}

const RELAY = {
  v: 1 as const,
  directorUrl: 'https://relay.example',
  cellUrl: 'https://cell.relay.example',
  assignmentEpoch: 1,
  relayHostId: 'a'.repeat(16),
  inviteToken: 'b'.repeat(43),
  inviteExpiresAt: NOW + 60_000,
  e2eeFraming: 2 as const
}

describe('reading a pairing code on the phone', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads the link Unfold Desktop writes, which only our own app opens', () => {
    const link = encodePairingOffer(LOCAL_OFFER)
    expect(link).toMatch(/^unfold-remote:\/\/pair\?code=/)
    expect(decodePairingUrl(link)).toEqual(LOCAL_OFFER)
  })

  it('also reads a pasted link with the official scheme', () => {
    const link = encodePairingOffer(LOCAL_OFFER).replace('unfold-remote:', 'orca:')
    expect(parsePairingCode(link)).toEqual(LOCAL_OFFER)
  })

  it('forgets a relay the code names, so the phone never dials one', () => {
    const link = encodePairingOffer({ ...LOCAL_OFFER, relay: RELAY })
    expect(decodePairingUrl(link)).toEqual(LOCAL_OFFER)
  })
})
