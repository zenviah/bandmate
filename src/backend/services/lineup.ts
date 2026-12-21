import { and, eq, inArray } from 'drizzle-orm'
import { ApiError } from '@shared/errors'
import type { AppDb } from '../db/connection'
import { instanceAssignments, members, roles } from '../db/schema'
import { notFound } from '../util'
import { assertInstanceExists, touchInstance } from './instances'

/**
 * Sets which roles a member plays on a date (e.g. Vocals + Acoustic Guitar).
 * An empty list removes the member from that date's lineup.
 */
export function setMemberRoles(
  db: AppDb,
  instanceId: string,
  memberId: string,
  roleIds: string[]
): void {
  const uniqueRoleIds = [...new Set(roleIds)]
  db.transaction((tx) => {
    assertInstanceExists(tx, instanceId)
    tx.delete(instanceAssignments)
      .where(
        and(
          eq(instanceAssignments.instanceId, instanceId),
          eq(instanceAssignments.memberId, memberId)
        )
      )
      .run()

    if (uniqueRoleIds.length > 0) {
      if (!tx.select({ id: members.id }).from(members).where(eq(members.id, memberId)).get()) {
        throw notFound('Band member')
      }
      const known = tx
        .select({ id: roles.id })
        .from(roles)
        .where(inArray(roles.id, uniqueRoleIds))
        .all()
      if (known.length !== uniqueRoleIds.length) {
        throw new ApiError('NOT_FOUND', 'One of the selected roles no longer exists.')
      }
      tx.insert(instanceAssignments)
        .values(uniqueRoleIds.map((roleId) => ({ instanceId, memberId, roleId })))
        .run()
    }
    touchInstance(tx, instanceId)
  })
}
