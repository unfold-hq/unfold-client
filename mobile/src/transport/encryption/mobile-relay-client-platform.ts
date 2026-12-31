import type { RelayClientPlatform } from '../../../../src/shared/remote-runtime/relay/client/relay-client-platform'
import { inflateMobileCompressedFrame } from './compressed-frame-inflate'
import { latchHostToE2EEV2 } from './e2ee-v2-host-latch'
import { MOBILE_PAIRED_E2EE_PRIMITIVES } from './mobile-paired-e2ee-primitives'
import { websocketPayloadToUint8SyncOrAsync } from './websocket-payload-bytes'
import { refuseRelaySocket } from '../relay/refuse-relay-socket'

export function createMobileRelayClientPlatform(
  createSocket?: (url: string, headers?: Record<string, string>) => WebSocket
): RelayClientPlatform {
  return {
    primitives: MOBILE_PAIRED_E2EE_PRIMITIVES,
    createSocket: (url, events, headers) => {
      const socket = createSocket ? createSocket(url, headers) : refuseRelaySocket()
      socket.onopen = events.onOpen
      socket.onmessage = (event) => events.onMessage(event.data)
      socket.onerror = events.onError
      socket.onclose = (event) => events.onClose(event.code, event.reason ?? '')
      return socket
    },
    decodeBinary: websocketPayloadToUint8SyncOrAsync,
    inflateFrame: inflateMobileCompressedFrame,
    latchHostToE2EEV2
  }
}

export const MOBILE_RELAY_CLIENT_PLATFORM: RelayClientPlatform = createMobileRelayClientPlatform()
