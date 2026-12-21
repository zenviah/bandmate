/// <reference types="vite/client" />
import type { BandmateBridge } from '@shared/bridge'

declare global {
  interface Window {
    /** Exposed by the Electron preload script (desktop only). */
    bandmate: BandmateBridge
  }
}

export {}
