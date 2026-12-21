import type { ApiMethod, BandmateApi } from '@shared/api'
import type { BandmateBridge } from '@shared/bridge'
import { ApiError } from '@shared/errors'
import { API_METHODS } from '@shared/schemas'

/**
 * BandmateApi over Electron IPC. Each method forwards (method, args) through the preload bridge
 * and turns error results back into ApiError. The method list comes from the shared schema map,
 * so this client can never drift from the interface.
 */
export function createIpcApi(bridge: BandmateBridge): BandmateApi {
  const api: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {}
  for (const method of API_METHODS) {
    const [namespace, name] = method.split('.') as [string, string]
    api[namespace] ??= {}
    api[namespace][name] = (...args: unknown[]) => call(bridge, method, args)
  }
  return api as unknown as BandmateApi
}

async function call(bridge: BandmateBridge, method: ApiMethod, args: unknown[]): Promise<unknown> {
  const result = await bridge.invoke(method, args)
  if (!result.ok) throw new ApiError(result.error.code, result.error.message)
  return result.value
}
