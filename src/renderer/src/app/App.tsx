import { MantineProvider } from '@mantine/core'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { RouterProvider } from 'react-router/dom'
import type { BandmateApi } from '@shared/api'
import { ApiProvider } from '../api/ApiProvider'
import { createQueryClient } from '../api/queries'
import { theme } from '../theme'
import { router } from './router'

export function App({ api }: { api: BandmateApi }) {
  const [queryClient] = useState(createQueryClient)
  return (
    <ApiProvider api={api}>
      <QueryClientProvider client={queryClient}>
        <MantineProvider theme={theme} defaultColorScheme="auto">
          <ModalsProvider>
            <Notifications position="bottom-right" />
            <RouterProvider router={router} />
          </ModalsProvider>
        </MantineProvider>
      </QueryClientProvider>
    </ApiProvider>
  )
}
