import type { ApiResult } from './errors'

// The single function the Electron preload script exposes to the renderer (window.bandmate).
// Keep this file dependency-free: the preload bundle imports it and runs sandboxed.

export const API_CHANNEL = 'bandmate:invoke'

export interface BandmateBridge {
  invoke(method: string, args: unknown[]): Promise<ApiResult<unknown>>
}
