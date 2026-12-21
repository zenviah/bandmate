import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { BandmateApi } from '@shared/api'
import { createDataApi } from '@backend/index'
import { createFilesApi } from './files'
import { registerApiHandler } from './ipc'
import { ProjectSession } from './projectSession'
import { RecentProjects } from './recentProjects'

// Lets automated tests run against a throwaway settings folder (recent projects list, etc.).
// Must happen before the single-instance lock, which is tied to this folder.
if (process.env['BANDMATE_USER_DATA_DIR']) {
  app.setPath('userData', process.env['BANDMATE_USER_DATA_DIR'])
}

let mainWindow: BrowserWindow | null = null
const getWindow = (): BrowserWindow | null => mainWindow

const devServerUrl = process.env['ELECTRON_RENDERER_URL']
const rendererFile = join(__dirname, '../renderer/index.html')
const rendererFileUrl = pathToFileURL(rendererFile).href

/** Only the app's own page may navigate the window or call the API. */
function isAppUrl(url: string): boolean {
  if (devServerUrl && !app.isPackaged) {
    try {
      if (new URL(url).origin === new URL(devServerUrl).origin) return true
    } catch {
      return false
    }
  }
  return url === rendererFileUrl || url.startsWith(`${rendererFileUrl}#`)
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Bandmate',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })
  mainWindow = window

  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })
  // The UI never opens other windows or leaves the app's page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault()
  })

  if (devServerUrl && !app.isPackaged) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(rendererFile)
  }
}

if (!app.requestSingleInstanceLock()) {
  // Another Bandmate window is already running; it gets focus via 'second-instance'.
  app.quit()
} else {
  const recent = new RecentProjects(join(app.getPath('userData'), 'recent-projects.json'))
  const session = new ProjectSession(recent, getWindow)

  const api: BandmateApi = {
    projects: session.api,
    files: createFilesApi(session.getDb, getWindow),
    ...createDataApi(session.getDb)
  }

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  void app.whenReady().then(() => {
    registerApiHandler(api, isAppUrl)
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => session.close())
}
