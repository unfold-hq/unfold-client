import { ipcRenderer } from 'electron'
import {
  UNFOLD_PUSH_CHANNEL,
  type UnfoldBridgeApi,
  type UnfoldPush
} from '#shared/unfold/unfold-bridge'
import type { PlaneAction } from '#shared/unfold/plane'
import { subscribeToIpc } from '../subscribe-to-ipc'

let listeners = 0

export const unfoldApi = {
  request: (args) => ipcRenderer.invoke('unfold:request', args),
  listen: (listener) => {
    const stop = subscribeToIpc(UNFOLD_PUSH_CHANNEL, (_event, push: UnfoldPush) => listener(push))
    listeners += 1
    if (listeners === 1) {
      void ipcRenderer.invoke('unfold:listen').catch(() => undefined)
    }
    return () => {
      stop()
      listeners -= 1
      if (listeners === 0) {
        void ipcRenderer.invoke('unfold:silence').catch(() => undefined)
      }
    }
  },
  transfer: (input) => ipcRenderer.invoke('unfold:transfer', input),
  keepFiles: (files) => ipcRenderer.invoke('unfold:keep-files', files),
  bringFilesBack: (files) => ipcRenderer.invoke('unfold:bring-files-back', files),
  consultProject: (args) => ipcRenderer.invoke('unfold:consult-project', args),
  writeTicket: (args) => ipcRenderer.invoke('unfold:write-ticket', args),
  cutTalk: (args) => ipcRenderer.invoke('unfold:cut-talk', args),
  catchUp: (args) => ipcRenderer.invoke('unfold:catch-up', args),
  markSpot: (args) => ipcRenderer.invoke('unfold:mark-spot', args),
  followSpot: (args) => ipcRenderer.invoke('unfold:follow-spot', args),
  showChange: (args) => ipcRenderer.invoke('unfold:show-change', args),
  nameFolder: (args) => ipcRenderer.invoke('unfold:name-folder', args),
  readChanges: (args) => ipcRenderer.invoke('unfold:read-changes', args),
  undoChanges: (args) => ipcRenderer.invoke('unfold:undo-changes', args),
  plane: {
    isSupported: () => ipcRenderer.invoke('unfold:plane-supported'),
    present: (presentation) => ipcRenderer.invoke('unfold:plane-present', presentation),
    onAction: (listener) =>
      subscribeToIpc('unfold:plane-action', (_event, action: PlaneAction) => listener(action)),
    settle: (card, problem) => ipcRenderer.invoke('unfold:plane-settle', card, problem),
    comeForward: () => ipcRenderer.invoke('unfold:plane-forward')
  }
} satisfies UnfoldBridgeApi
