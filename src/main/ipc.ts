import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { BandmateApi } from '@shared/api'
import { API_CHANNEL } from '@shared/bridge'
import { ApiError, toErrorPayload, type ApiResult } from '@shared/errors'
import { apiInputSchemas, describeValidationError, isApiMethod } from '@shared/schemas'

type AnyMethod = (...args: unknown[]) => Promise<unknown>

/**
 * The desktop transport for BandmateApi: one IPC channel carrying (method, args).
 * Every call is checked (trusted sender, known method, valid arguments) before it reaches the
 * implementation, and every outcome is returned as an ApiResult so errors keep their code.
 */
export function registerApiHandler(api: BandmateApi, isTrustedUrl: (url: string) => boolean): void {
  ipcMain.handle(
    API_CHANNEL,
    async (
      event: IpcMainInvokeEvent,
      method: unknown,
      args: unknown
    ): Promise<ApiResult<unknown>> => {
      try {
        const senderUrl = event.senderFrame?.url
        if (!senderUrl || !isTrustedUrl(senderUrl)) {
          throw new ApiError('FORBIDDEN', 'Request from an untrusted page was refused.')
        }
        if (typeof method !== 'string' || !isApiMethod(method)) {
          throw new ApiError('UNKNOWN_METHOD', `Unknown API method: ${String(method)}`)
        }
        const parsed = apiInputSchemas[method].safeParse(args)
        if (!parsed.success) {
          throw new ApiError('VALIDATION', describeValidationError(parsed.error))
        }
        const [namespace, name] = method.split('.') as [keyof BandmateApi, string]
        const target = api[namespace] as unknown as Record<string, AnyMethod>
        const value = await target[name](...(parsed.data as unknown[]))
        return { ok: true, value }
      } catch (error) {
        if (!(error instanceof ApiError))
          console.error(`[bandmate] ${String(method)} failed:`, error)
        return { ok: false, error: toErrorPayload(error) }
      }
    }
  )
}
