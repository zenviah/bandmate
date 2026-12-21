import { contextBridge, ipcRenderer } from 'electron'
import { API_CHANNEL, type BandmateBridge } from '@shared/bridge'

// The renderer gets exactly one capability: sending (method, args) to the main process, which
// validates everything. No Node or Electron APIs are exposed.
const bridge: BandmateBridge = {
  invoke: (method, args) => ipcRenderer.invoke(API_CHANNEL, method, args)
}

contextBridge.exposeInMainWorld('bandmate', bridge)
