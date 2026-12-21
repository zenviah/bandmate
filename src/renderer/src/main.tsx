import '@mantine/core/styles.layer.css'
import '@mantine/dates/styles.layer.css'
import '@mantine/notifications/styles.layer.css'
import './styles/global.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createIpcApi } from './api/ipcClient'
import { App } from './app/App'

// The one place that decides how the UI reaches the backend. A web build would create an
// HTTP-based BandmateApi here instead; no component would need to change.
const api = createIpcApi(window.bandmate)

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>
)
