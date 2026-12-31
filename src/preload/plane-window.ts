import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { PlaneHost } from '#shared/unfold/plane'

function hear<T>(channel: string, listener: (value: T) => void): () => void {
  const deliver = (_event: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, deliver)
  return () => ipcRenderer.off(channel, deliver)
}

const planeHost: PlaneHost = {
  getPresentation: () => ipcRenderer.invoke('plane:presentation'),
  onPresentation: (listener) => hear('plane:presentation', listener),
  onArrive: (listener) => hear('plane:arrive', listener),
  onUnfold: (listener) => hear('plane:unfold', listener),
  onAway: (listener) => hear('plane:away', listener),
  pull: () => ipcRenderer.invoke('plane:pull'),
  drag: () => ipcRenderer.invoke('plane:drag'),
  letGo: () => ipcRenderer.invoke('plane:let-go'),
  press: () => ipcRenderer.invoke('plane:press'),
  openMenu: () => ipcRenderer.invoke('plane:menu'),
  look: (key) => ipcRenderer.invoke('plane:look', key),
  onRope: (listener) => hear('plane:rope', listener),
  onFly: (listener) => hear('plane:fly', listener),
  landed: () => ipcRenderer.invoke('plane:landed'),
  getShot: () => ipcRenderer.invoke('plane:shot'),
  onProblem: (listener) => hear('plane:problem', listener),
  fit: (height) => ipcRenderer.invoke('plane:fit', height),
  choose: (what, id) => ipcRenderer.invoke('plane:choose', what, id),
  say: (said, from) => ipcRenderer.invoke('plane:say', said, from),
  allowPictures: () => ipcRenderer.invoke('plane:allow-pictures'),
  neverMind: () => ipcRenderer.invoke('plane:never-mind')
}

contextBridge.exposeInMainWorld('planeHost', planeHost)
