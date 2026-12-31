import type { WebContents } from 'electron'
import { z } from 'zod'
import { errorMessage } from '#shared/errors/error-message'
import { lazyZodSchema } from '#shared/schema/lazy-zod-schema'
import {
  UNFOLD_PLUGIN_KEY,
  UNFOLD_PUSH_CHANNEL,
  type UnfoldAnswer
} from '#shared/unfold/unfold-bridge'
import {
  pluginBridgeNameSchema,
  type PluginPanelCaller
} from '#shared/plugins/workers/plugin-panel-bridge-protocol'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { PluginService } from '../plugins/plugin-service'
import { addFanoutListener } from '../runtime/events/event-listener-fanout'

/** A ticket's tracker and Unfold together can take longer than a panel's own requests. */
const REQUEST_TIMEOUT_MS = 90_000

const requestSchema = lazyZodSchema(() =>
  z.object({ name: pluginBridgeNameSchema, input: z.unknown() }).strict()
)

/** The app's own screens speak to the plugin as one more open panel per window. */
const callerOf = (sender: WebContents): PluginPanelCaller => ({
  id: `unfold-app-${sender.id}`,
  surface: 'panel',
  contributionId: 'unfold'
})

export function registerUnfoldBridgeHandlers(
  plugins: () => Promise<PluginService>,
  ipc: IpcHandleRegistrar
): void {
  const channels = new Map<number, { stop: () => void; releaseDestroyed: () => void }>()
  const close = (id: number): void => {
    const channel = channels.get(id)
    channels.delete(id)
    channel?.releaseDestroyed()
    channel?.stop()
  }
  ipc.handle('unfold:request', async ({ sender }, args: unknown): Promise<UnfoldAnswer> => {
    const { name, input } = requestSchema.parse(args)
    const service = await plugins()
    await service.whenReady()
    try {
      const output = await service.panelBridge.request({
        pluginKey: UNFOLD_PLUGIN_KEY,
        caller: callerOf(sender),
        name,
        input,
        timeoutMs: REQUEST_TIMEOUT_MS
      })
      return { ok: true, output }
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
      return { ok: false, code, message: errorMessage(error) }
    }
  })
  ipc.handle('unfold:listen', async ({ sender }): Promise<void> => {
    const service = await plugins()
    await service.whenReady()
    const caller = callerOf(sender)
    const stop = await service.panelBridge.open(caller, UNFOLD_PLUGIN_KEY, (push) => {
      if (push.kind === 'message' && !sender.isDestroyed()) {
        sender.send(UNFOLD_PUSH_CHANNEL, { event: push.event, payload: push.payload })
      }
    })
    if (sender.isDestroyed()) {
      stop()
      return
    }
    close(sender.id)
    channels.set(sender.id, {
      stop,
      releaseDestroyed: addFanoutListener(sender, 'destroyed', () => {
        channels.delete(sender.id)
        service.panelBridge.close(caller.id)
      })
    })
  })
  ipc.handle('unfold:silence', ({ sender }): void => close(sender.id))
}
