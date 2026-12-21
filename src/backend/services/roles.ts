import { and, asc, eq, max, ne, sql } from 'drizzle-orm'
import { ApiError } from '@shared/errors'
import type { RoleInput } from '@shared/schemas'
import type { Role } from '@shared/types'
import type { AppDb, Executor } from '../db/connection'
import { roles } from '../db/schema'
import { newId, notFound, nowIso } from '../util'

function toRole(row: typeof roles.$inferSelect): Role {
  return { id: row.id, name: row.name, sortOrder: row.sortOrder }
}

function getRoleRow(db: Executor, roleId: string): typeof roles.$inferSelect {
  const row = db.select().from(roles).where(eq(roles.id, roleId)).get()
  if (!row) throw notFound('Role')
  return row
}

function assertNameAvailable(db: Executor, name: string, exceptRoleId?: string): void {
  const clash = db
    .select({ id: roles.id })
    .from(roles)
    .where(
      and(
        sql`lower(${roles.name}) = lower(${name})`,
        exceptRoleId ? ne(roles.id, exceptRoleId) : undefined
      )
    )
    .get()
  if (clash) throw new ApiError('CONFLICT', `There is already a role called "${name}".`)
}

export function listRoles(db: AppDb): Role[] {
  return db
    .select()
    .from(roles)
    .orderBy(asc(roles.sortOrder), asc(sql`lower(${roles.name})`))
    .all()
    .map(toRole)
}

export function createRole(db: AppDb, input: RoleInput): Role {
  assertNameAvailable(db, input.name)
  const last =
    db
      .select({ value: max(roles.sortOrder) })
      .from(roles)
      .get()?.value ?? -1
  const now = nowIso()
  const row = {
    id: newId(),
    name: input.name,
    sortOrder: last + 1,
    createdAt: now,
    updatedAt: now
  }
  db.insert(roles).values(row).run()
  return toRole(row)
}

export function updateRole(db: AppDb, roleId: string, input: RoleInput): Role {
  getRoleRow(db, roleId)
  assertNameAvailable(db, input.name, roleId)
  db.update(roles).set({ name: input.name, updatedAt: nowIso() }).where(eq(roles.id, roleId)).run()
  return toRole(getRoleRow(db, roleId))
}

/** Cascades: removes the role from members and lineups. */
export function deleteRole(db: AppDb, roleId: string): void {
  const result = db.delete(roles).where(eq(roles.id, roleId)).run()
  if (result.changes === 0) throw notFound('Role')
}
