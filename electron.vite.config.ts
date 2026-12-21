import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const sharedDir = resolve('src/shared')
const backendDir = resolve('src/backend')

export default defineConfig({
  // Electron main process: the desktop "backend" (window, dialogs, IPC, SQLite).
  main: {
    resolve: {
      alias: { '@shared': sharedDir, '@backend': backendDir }
    }
  },
  // Preload bridge: must stay tiny and dependency-free (it runs sandboxed).
  preload: {
    resolve: {
      alias: { '@shared': sharedDir }
    }
  },
  // React UI. It can only reach the backend through the BandmateApi interface,
  // so there is deliberately no '@backend' alias here.
  renderer: {
    resolve: {
      alias: { '@shared': sharedDir, '@renderer': resolve('src/renderer/src') }
    },
    build: { minify: true },
    plugins: [react()]
  }
})
