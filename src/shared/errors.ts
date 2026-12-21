// Errors that cross the interface layer. They travel as plain data ({ code, message }) so the
// same shape works over Electron IPC today and HTTP later; clients rethrow them as ApiError.

export const API_ERROR_CODES = [
  'NO_PROJECT',
  'NOT_A_PROJECT',
  'NEWER_VERSION',
  'NOT_FOUND',
  'VALIDATION',
  'CONFLICT',
  'TOO_LARGE',
  'UNKNOWN_METHOD',
  'FORBIDDEN',
  'IO',
  'INTERNAL'
] as const

export type ApiErrorCode = (typeof API_ERROR_CODES)[number]

export interface ApiErrorPayload {
  code: ApiErrorCode
  message: string
}

export type ApiResult<T> = { ok: true; value: T } | { ok: false; error: ApiErrorPayload }

export class ApiError extends Error {
  readonly code: ApiErrorCode

  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export function toErrorPayload(error: unknown): ApiErrorPayload {
  if (error instanceof ApiError) return { code: error.code, message: error.message }
  const message = error instanceof Error ? error.message : String(error)
  return { code: 'INTERNAL', message }
}
