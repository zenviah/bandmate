import { and, asc, desc, eq, gt, lt, max } from 'drizzle-orm'
import type { MoveDirection } from '@shared/schemas'
import type { AppDb } from '../db/connection'
import { instanceSongs, songs } from '../db/schema'
import { newId, notFound } from '../util'
import { assertInstanceExists, touchInstance } from './instances'

export function addToSetlist(db: AppDb, instanceId: string, songId: string): void {
  db.transaction((tx) => {
    assertInstanceExists(tx, instanceId)
    if (!tx.select({ id: songs.id }).from(songs).where(eq(songs.id, songId)).get()) {
      throw notFound('Song')
    }
    const last = tx
      .select({ value: max(instanceSongs.position) })
      .from(instanceSongs)
      .where(eq(instanceSongs.instanceId, instanceId))
      .get()?.value
    tx.insert(instanceSongs)
      .values({ id: newId(), instanceId, songId, position: (last ?? -1) + 1 })
      .run()
    touchInstance(tx, instanceId)
  })
}

/** Swaps a setlist item with its neighbour. Moving past either end does nothing. */
export function moveSetlistItem(db: AppDb, itemId: string, direction: MoveDirection): void {
  db.transaction((tx) => {
    const item = tx.select().from(instanceSongs).where(eq(instanceSongs.id, itemId)).get()
    if (!item) throw notFound('Setlist item')
    const neighbour = tx
      .select()
      .from(instanceSongs)
      .where(
        and(
          eq(instanceSongs.instanceId, item.instanceId),
          direction === 'up'
            ? lt(instanceSongs.position, item.position)
            : gt(instanceSongs.position, item.position)
        )
      )
      .orderBy(direction === 'up' ? desc(instanceSongs.position) : asc(instanceSongs.position))
      .limit(1)
      .get()
    if (!neighbour) return
    tx.update(instanceSongs)
      .set({ position: neighbour.position })
      .where(eq(instanceSongs.id, item.id))
      .run()
    tx.update(instanceSongs)
      .set({ position: item.position })
      .where(eq(instanceSongs.id, neighbour.id))
      .run()
    touchInstance(tx, item.instanceId)
  })
}

/** Removes an item and renumbers the rest (0, 1, 2, ...). */
export function removeFromSetlist(db: AppDb, itemId: string): void {
  db.transaction((tx) => {
    const item = tx.select().from(instanceSongs).where(eq(instanceSongs.id, itemId)).get()
    if (!item) throw notFound('Setlist item')
    tx.delete(instanceSongs).where(eq(instanceSongs.id, itemId)).run()
    const remaining = tx
      .select({ id: instanceSongs.id })
      .from(instanceSongs)
      .where(eq(instanceSongs.instanceId, item.instanceId))
      .orderBy(asc(instanceSongs.position))
      .all()
    remaining.forEach((row, position) => {
      tx.update(instanceSongs).set({ position }).where(eq(instanceSongs.id, row.id)).run()
    })
    touchInstance(tx, item.instanceId)
  })
}
