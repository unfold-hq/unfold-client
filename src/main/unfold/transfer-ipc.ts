import { app } from 'electron'
import { join } from 'node:path'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import { transferRequest, type TransferResult } from '#shared/unfold/transfer'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import { receiver } from './transfer-receiver'

export function registerTransfer(ipc: IpcHandleRegistrar, store: Store) {
  const windows = new WeakMap<Electron.WebContents, Map<string, ReturnType<typeof receiver>>>()
  ipc.handle('unfold:transfer', async ({ sender }, args: unknown): Promise<TransferResult> => {
    try {
      const input = transferRequest.parse(args)
      const repo = store.getRepos().find((row) => row.id === input.repo)
      if (
        !repo ||
        getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID ||
        repo.path.startsWith('\\\\')
      ) {
        return { kind: 'unavailable' }
      }
      const keys = windows.get(sender) ?? new Map<string, ReturnType<typeof receiver>>()
      windows.set(sender, keys)
      const id = JSON.stringify([repo.id, repo.path, input.target])
      if (!keys.has(id) && input.action === 'prepare' && keys.size < 12) {
        keys.set(id, receiver(input.target))
      }
      const receive = await keys.get(id)
      if (!receive) {
        return { kind: 'unavailable' }
      }
      return await receive(input, repo.path, join(app.getPath('home'), '.unfold', 'transfers'))
    } catch {
      return { kind: 'unavailable' }
    }
  })
}
