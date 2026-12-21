import { randomUUID } from 'node:crypto'
import { ApiError } from '@shared/errors'

export function newId(): string {
  return randomUUID()
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function notFound(what: string): ApiError {
  return new ApiError('NOT_FOUND', `${what} not found. It may have been deleted.`)
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}
