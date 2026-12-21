import { createContext, useContext, type ReactNode } from 'react'
import type { BandmateApi } from '@shared/api'

const ApiContext = createContext<BandmateApi | null>(null)

export function ApiProvider({ api, children }: { api: BandmateApi; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}

/** The interface layer: the only way components reach data, files and projects. */
export function useApi(): BandmateApi {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi() must be used inside <ApiProvider>')
  return api
}
