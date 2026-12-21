import { asc, eq, inArray, sql } from 'drizzle-orm'
import { ApiError } from '@shared/errors'
import type { MemberInput } from '@shared/schemas'
import type { Member, MemberRole } from '@shared/types'
import type { AppDb, Executor } from '../db/connection'
import { memberRoles, members, roles } from '../db/schema'
import { newId, notFound, nowIso } from '../util'

function loadMemberRoles(db: Executor, memberIds?: string[]): Map<string, MemberRole[]> {
  const rows = db
    .select({
      memberId: memberRoles.memberId,
      roleId: roles.id,
      roleName: roles.name,
      proficiency: memberRoles.proficiency
    })
    .from(memberRoles)
    .innerJoin(roles, eq(roles.id, memberRoles.roleId))
    .where(memberIds ? inArray(memberRoles.memberId, memberIds) : undefined)
    .orderBy(asc(roles.sortOrder), asc(sql`lower(${roles.name})`))
    .all()

  const byMember = new Map<string, MemberRole[]>()
  for (const { memberId, ...role } of rows) {
    const list = byMember.get(memberId) ?? []
    list.push(role)
    byMember.set(memberId, list)
  }
  return byMember
}

/** Replaces a member's roles. Unknown role ids are rejected; duplicates keep the last entry. */
function writeMemberRoles(tx: Executor, memberId: string, input: MemberInput['roles']): void {
  tx.delete(memberRoles).where(eq(memberRoles.memberId, memberId)).run()
  const unique = [...new Map(input.map((entry) => [entry.roleId, entry])).values()]
  if (unique.length === 0) return

  const known = new Set(
    tx
      .select({ id: roles.id })
      .from(roles)
      .where(
        inArray(
          roles.id,
          unique.map((entry) => entry.roleId)
        )
      )
      .all()
      .map((row) => row.id)
  )
  if (unique.some((entry) => !known.has(entry.roleId))) {
    throw new ApiError('NOT_FOUND', 'One of the selected roles no longer exists.')
  }
  tx.insert(memberRoles)
    .values(
      unique.map((entry) => ({ memberId, roleId: entry.roleId, proficiency: entry.proficiency }))
    )
    .run()
}

export function listMembers(db: AppDb): Member[] {
  const rows = db
    .select()
    .from(members)
    .orderBy(asc(sql`lower(${members.name})`))
    .all()
  const rolesByMember = loadMemberRoles(db)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    frequency: row.frequency,
    roles: rolesByMember.get(row.id) ?? []
  }))
}

export function getMember(db: Executor, memberId: string): Member {
  const row = db.select().from(members).where(eq(members.id, memberId)).get()
  if (!row) throw notFound('Band member')
  return {
    id: row.id,
    name: row.name,
    frequency: row.frequency,
    roles: loadMemberRoles(db, [memberId]).get(memberId) ?? []
  }
}

export function createMember(db: AppDb, input: MemberInput): Member {
  const id = newId()
  const now = nowIso()
  db.transaction((tx) => {
    tx.insert(members)
      .values({ id, name: input.name, frequency: input.frequency, createdAt: now, updatedAt: now })
      .run()
    writeMemberRoles(tx, id, input.roles)
  })
  return getMember(db, id)
}

export function updateMember(db: AppDb, memberId: string, input: MemberInput): Member {
  db.transaction((tx) => {
    const result = tx
      .update(members)
      .set({ name: input.name, frequency: input.frequency, updatedAt: nowIso() })
      .where(eq(members.id, memberId))
      .run()
    if (result.changes === 0) throw notFound('Band member')
    writeMemberRoles(tx, memberId, input.roles)
  })
  return getMember(db, memberId)
}

/** Cascades: removes the member from all lineups. */
export function deleteMember(db: AppDb, memberId: string): void {
  const result = db.delete(members).where(eq(members.id, memberId)).run()
  if (result.changes === 0) throw notFound('Band member')
}
