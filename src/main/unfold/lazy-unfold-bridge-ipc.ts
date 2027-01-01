import { registerLazyIpcHandleGroup } from '../ipc/lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import type { PluginService } from '../plugins/plugin-service'
import type { SmallModelDeps } from './ask-small-model'

const UNFOLD_BRIDGE_CHANNELS = ['unfold:request', 'unfold:listen', 'unfold:silence'] as const
const KEPT_FILES_CHANNELS = ['unfold:keep-files', 'unfold:bring-files-back'] as const
const TICKET_WRITER_CHANNELS = ['unfold:write-ticket'] as const
const TALK_CUTTER_CHANNELS = ['unfold:cut-talk'] as const
const CATCH_UP_CHANNELS = ['unfold:catch-up'] as const
const PAGE_SPOT_CHANNELS = ['unfold:mark-spot', 'unfold:follow-spot', 'unfold:show-change'] as const
const POINTED_FILES_CHANNELS = [
  'unfold:name-folder',
  'unfold:read-changes',
  'unfold:undo-changes'
] as const

const PLANE_CHANNELS = [
  'unfold:plane-supported',
  'unfold:plane-present',
  'unfold:plane-settle',
  'unfold:plane-forward',
  'plane:presentation',
  'plane:pull',
  'plane:drag',
  'plane:let-go',
  'plane:press',
  'plane:menu',
  'plane:look',
  'plane:landed',
  'plane:shot',
  'plane:fit',
  'plane:choose',
  'plane:say',
  'plane:allow-pictures',
  'plane:never-mind'
] as const

export function registerLazyUnfoldBridgeHandlers(
  plugins: () => Promise<PluginService>,
  smallModel: SmallModelDeps,
  store: Store
): void {
  registerLazyIpcHandleGroup(['unfold:transfer'], async (ipc) => {
    const { transferHandler } = await import('./transfer-ipc')
    ipc.handle('unfold:transfer', transferHandler(store))
  })
  registerLazyIpcHandleGroup(UNFOLD_BRIDGE_CHANNELS, async (ipc) => {
    const { registerUnfoldBridgeHandlers } = await import('./unfold-bridge-ipc')
    registerUnfoldBridgeHandlers(plugins, ipc)
  })
  registerLazyIpcHandleGroup(KEPT_FILES_CHANNELS, async (ipc) => {
    const { registerKeptFilesHandlers } = await import('./kept-files-ipc')
    registerKeptFilesHandlers(ipc)
  })
  registerLazyIpcHandleGroup(['unfold:consult-project'], async (ipc) => {
    const { consultProject } = await import('./project-consultation')
    ipc.handle('unfold:consult-project', (_event, input: unknown) =>
      consultProject(input, smallModel)
    )
  })
  registerLazyIpcHandleGroup(TICKET_WRITER_CHANNELS, async (ipc) => {
    const { registerTicketWriterHandlers } = await import('./ticket-writer-ipc')
    registerTicketWriterHandlers(smallModel, ipc)
  })
  registerLazyIpcHandleGroup(TALK_CUTTER_CHANNELS, async (ipc) => {
    const { registerTalkCutterHandlers } = await import('./talk-cutter-ipc')
    registerTalkCutterHandlers(smallModel, ipc)
  })
  registerLazyIpcHandleGroup(CATCH_UP_CHANNELS, async (ipc) => {
    const { registerCatchUpHandlers } = await import('./catch-up-ipc')
    registerCatchUpHandlers(store, ipc)
  })
  registerLazyIpcHandleGroup(PAGE_SPOT_CHANNELS, async (ipc) => {
    const { registerPageSpotHandlers } = await import('./page-spot-ipc')
    registerPageSpotHandlers(ipc)
  })
  registerLazyIpcHandleGroup(POINTED_FILES_CHANNELS, async (ipc) => {
    const { registerPointedFilesHandlers } = await import('./pointed-files-ipc')
    registerPointedFilesHandlers(store, ipc)
  })
  registerLazyIpcHandleGroup(PLANE_CHANNELS, async (ipc) => {
    const { registerPlaneHandlers } = await import('./plane/plane-ipc')
    registerPlaneHandlers(ipc)
  })
}
