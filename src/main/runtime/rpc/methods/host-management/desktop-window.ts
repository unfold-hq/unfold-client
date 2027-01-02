import {
  DESKTOP_OPEN_MOBILE_PAIRING_METHOD,
  DesktopOpenMobilePairingParamsSchema
} from '#shared/remote-runtime/pairing/paired-desktop-mobile-offer-contract'
import { defineMethod } from '../../core'
import {
  requestBackgroundWindowOpen,
  requestMobilePairingUiOpen
} from '../../../../window/activation/background-window-open'
import type { RpcResultByMethod } from '#shared/rpc-contract/rpc-result-by-method'

import { broadcastToAllWindows } from '../../../../host/full-window-broadcast-port'

export const DESKTOP_WINDOW_METHODS = [
  defineMethod({
    name: 'desktop.resolveOwnChat',
    permission: 'desktop-control',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: null,
    handler: (_, ctx): RpcResultByMethod['desktop.resolveOwnChat'] => {
      const session = ctx.orchestrationCaller
      if (
        ctx.caller?.kind !== 'local-cli' ||
        ctx.pairedDeviceId ||
        ctx.plugin ||
        (ctx.callerScope && ctx.callerScope.kind !== 'owner') ||
        !session ||
        session.kind === 'peer'
      ) {
        throw new Error('local_chat_required')
      }
      broadcastToAllWindows('ui:resolveOwnChat', session.sessionId)
      return { requested: true }
    }
  }),
  // `orca open` asks the running app instead of relaunching it, which would hand it the foreground.
  defineMethod({
    name: 'desktop.openWindowInBackground',
    permission: 'desktop-control',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: null,
    handler: async (): Promise<RpcResultByMethod['desktop.openWindowInBackground']> => ({
      requested: await requestBackgroundWindowOpen()
    })
  }),
  // Opens Settings > Mobile on screen; owner desktop only, never mints or returns credentials.
  defineMethod({
    name: DESKTOP_OPEN_MOBILE_PAIRING_METHOD,
    permission: 'desktop-control',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: DesktopOpenMobilePairingParamsSchema,
    handler: async ({ environmentId }, ctx) => {
      if (ctx.callerScope && ctx.callerScope.kind !== 'owner') {
        throw new Error('desktop_owner_required')
      }
      return {
        opened: await requestMobilePairingUiOpen(environmentId),
        host: environmentId ?? 'local'
      }
    }
  })
]
