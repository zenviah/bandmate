import Database from 'better-sqlite3'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import type { BandmateApi } from '@shared/api'
import { ApiError } from '@shared/errors'
import { API_METHODS } from '@shared/schemas'
import type { AppDb } from './db/connection'
import { attachmentData } from './db/schema'
import { createDataApi } from './index'
import { createMemoryProject, createProjectFile, DEFAULT_ROLES, openProjectFile } from './project'

// Reference calendar: Sundays in December 2026 are the 6th, 13th, 20th and 27th.
const TODAY = '2026-12-15'

let db: AppDb
let api: ReturnType<typeof createDataApi>

beforeEach(() => {
  db = createMemoryProject()
  api = createDataApi(() => db)
})

async function expectApiError(promise: Promise<unknown>, code: ApiError['code']): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(ApiError)
  await expect(promise).rejects.toMatchObject({ code })
}

async function roleId(name: string): Promise<string> {
  const role = (await api.roles.list()).find((r) => r.name === name)
  if (!role) throw new Error(`missing role ${name}`)
  return role.id
}

async function weeklySundayEvent(name = 'Sunday Service') {
  return api.events.create({
    name,
    startDate: '2026-12-06',
    startTime: '10:00',
    recurrence: { freq: 'weekly', interval: 1, weekdays: ['SU'] }
  })
}

async function datesOf(eventId: string, from = '2026-12-01', to = '2026-12-31') {
  return (await api.instances.list({ from, to, eventId })).map((i) => i.date)
}

describe('roles', () => {
  it('seeds new projects with default roles in order', async () => {
    expect((await api.roles.list()).map((r) => r.name)).toEqual(DEFAULT_ROLES)
  })

  it('rejects duplicate names regardless of case', async () => {
    await expectApiError(api.roles.create({ name: 'vocals' }), 'CONFLICT')
    const choir = await api.roles.create({ name: 'Choir' })
    expect(choir.sortOrder).toBe(DEFAULT_ROLES.length)
    await expectApiError(api.roles.update(choir.id, { name: 'DRUMS' }), 'CONFLICT')
    expect((await api.roles.update(choir.id, { name: 'Choir Lead' })).name).toBe('Choir Lead')
  })
})

describe('members', () => {
  it('stores frequency and roles with proficiency', async () => {
    const vocals = await roleId('Vocals')
    const guitar = await roleId('Acoustic Guitar')
    const member = await api.members.create({
      name: 'Alice',
      frequency: 2,
      roles: [
        { roleId: guitar, proficiency: 3 },
        { roleId: vocals, proficiency: 4.5 }
      ]
    })
    // Roles come back in role order (Vocals before Acoustic Guitar).
    expect(member).toMatchObject({
      name: 'Alice',
      frequency: 2,
      roles: [
        { roleId: vocals, roleName: 'Vocals', proficiency: 4.5 },
        { roleId: guitar, roleName: 'Acoustic Guitar', proficiency: 3 }
      ]
    })

    const updated = await api.members.update(member.id, {
      name: 'Alice B',
      frequency: null,
      roles: [{ roleId: guitar, proficiency: null }]
    })
    expect(updated).toMatchObject({
      name: 'Alice B',
      frequency: null,
      roles: [{ roleId: guitar, proficiency: null }]
    })
  })

  it('rejects unknown roles and missing members', async () => {
    await expectApiError(
      api.members.create({
        name: 'Bob',
        frequency: 1,
        roles: [{ roleId: crypto.randomUUID(), proficiency: 1 }]
      }),
      'NOT_FOUND'
    )
    expect(await api.members.list()).toEqual([])
    await expectApiError(api.members.get(crypto.randomUUID()), 'NOT_FOUND')
  })

  it('drops a deleted role from members', async () => {
    const drums = await roleId('Drums')
    const member = await api.members.create({
      name: 'Carl',
      frequency: 1,
      roles: [{ roleId: drums, proficiency: 5 }]
    })
    await api.roles.delete(drums)
    expect((await api.members.get(member.id)).roles).toEqual([])
  })
})

describe('songs and attachments', () => {
  it('round-trips attachment bytes and counts them', async () => {
    const song = await api.songs.create({ title: 'Amazing Grace', artist: ' ', lyrics: 'Verse 1' })
    expect(song.artist).toBeNull()

    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255])
    const [attachment] = await api.attachments.add(song.id, [
      { name: '../charts/grace.pdf', mimeType: 'application/pdf', data: bytes },
      { name: 'notes.txt', mimeType: '', data: new Uint8Array([65]) }
    ])
    expect(attachment).toMatchObject({ fileName: 'grace.pdf', sizeBytes: 6 })

    const content = await api.attachments.getContent(attachment.id)
    expect(Array.from(content.data)).toEqual(Array.from(bytes))
    expect(content.mimeType).toBe('application/pdf')

    const listed = await api.attachments.list(song.id)
    expect(listed.map((a) => a.mimeType)).toContain('application/octet-stream')
    expect((await api.songs.list())[0]).toMatchObject({
      title: 'Amazing Grace',
      attachmentCount: 2
    })
  })

  it('deletes attachments with their song', async () => {
    const song = await api.songs.create({ title: 'Song', artist: null, lyrics: '' })
    await api.attachments.add(song.id, [
      { name: 'a.txt', mimeType: 'text/plain', data: new Uint8Array(3) }
    ])
    await api.songs.delete(song.id)
    expect(db.select().from(attachmentData).all()).toEqual([])
  })

  it('refuses attachments over the size limit', async () => {
    const song = await api.songs.create({ title: 'Big', artist: null, lyrics: '' })
    const tooBig = new Uint8Array(50 * 1024 * 1024 + 1)
    await expectApiError(
      api.attachments.add(song.id, [{ name: 'huge.bin', mimeType: '', data: tooBig }]),
      'TOO_LARGE'
    )
  })
})

describe('event dates', () => {
  it('creates one-off event dates only within the requested range', async () => {
    const event = await api.events.create({
      name: 'Carols',
      startDate: '2026-12-24',
      startTime: null,
      recurrence: null
    })
    expect(await datesOf(event.id)).toEqual(['2026-12-24'])
    expect(await datesOf(event.id, '2026-12-25', '2026-12-31')).toEqual([])
  })

  it('creates repeating dates lazily and idempotently', async () => {
    const event = await weeklySundayEvent()
    const first = await api.instances.list({ from: '2026-12-01', to: '2026-12-31' })
    expect(first.map((i) => i.date)).toEqual([
      '2026-12-06',
      '2026-12-13',
      '2026-12-20',
      '2026-12-27'
    ])
    expect(first[0]).toMatchObject({
      eventName: 'Sunday Service',
      startTime: '10:00',
      detached: false
    })
    const again = await api.instances.list({
      from: '2026-12-01',
      to: '2026-12-31',
      eventId: event.id
    })
    expect(again.map((i) => i.id)).toEqual(first.map((i) => i.id))
  })

  it('keeps a skipped date skipped', async () => {
    const event = await weeklySundayEvent()
    const [first] = await api.instances.list({ from: '2026-12-06', to: '2026-12-06' })
    await api.instances.setSkipped(first.id, true)
    const listed = await api.instances.list({
      from: '2026-12-01',
      to: '2026-12-31',
      eventId: event.id
    })
    expect(listed).toHaveLength(4)
    expect(listed[0]).toMatchObject({ id: first.id, skipped: true })
  })

  it('orders dates by date, then time, then event name', async () => {
    await weeklySundayEvent('Morning')
    await api.events.create({
      name: 'Early',
      startDate: '2026-12-06',
      startTime: '08:00',
      recurrence: { freq: 'weekly', interval: 1 }
    })
    const names = (await api.instances.list({ from: '2026-12-06', to: '2026-12-06' })).map(
      (i) => i.eventName
    )
    expect(names).toEqual(['Early', 'Morning'])
  })
})

describe('editing an event schedule', () => {
  it('rebuilds the whole series when no date has been used yet', async () => {
    const event = await weeklySundayEvent()
    await datesOf(event.id)
    const { change } = await api.events.update(
      event.id,
      {
        ...event,
        startDate: '2026-12-05',
        recurrence: { freq: 'weekly', interval: 1, weekdays: ['SA'] }
      },
      { today: TODAY }
    )
    expect(change).toEqual({ removed: 4, detached: 0, reattached: 0 })
    expect(await datesOf(event.id)).toEqual([
      '2026-12-05',
      '2026-12-12',
      '2026-12-19',
      '2026-12-26'
    ])
  })

  it('keeps used dates (detached), removes empty ones and never touches the past', async () => {
    const event = await weeklySundayEvent()
    const member = await api.members.create({ name: 'Dee', frequency: 1, roles: [] })
    const vocals = await roleId('Vocals')
    const [dec6, dec13, dec20] = await api.instances.list({
      from: '2026-12-01',
      to: '2026-12-31',
      eventId: event.id
    })
    await api.lineup.setMemberRoles(dec6.id, member.id, [vocals]) // used, in the past
    await api.instances.setNotes(dec20.id, 'Christmas songs') // used, in the future

    const { change } = await api.events.update(
      event.id,
      { ...event, recurrence: { freq: 'weekly', interval: 1, weekdays: ['SA'] } },
      { today: TODAY }
    )
    // 20th (notes) is kept but detached; 27th (empty, future) removed; 6th and 13th are past.
    expect(change).toEqual({ removed: 1, detached: 1, reattached: 0 })
    const listed = await api.instances.list({
      from: '2026-12-01',
      to: '2026-12-31',
      eventId: event.id
    })
    expect(listed.map((i) => [i.date, i.detached])).toEqual([
      ['2026-12-06', false],
      ['2026-12-13', false],
      ['2026-12-19', false],
      ['2026-12-20', true],
      ['2026-12-26', false]
    ])
    expect(listed.map((i) => i.id)).toContain(dec13.id)

    // Switching back to Sundays re-attaches the kept date instead of duplicating it.
    const back = await api.events.update(event.id, event, { today: TODAY })
    expect(back.change).toEqual({ removed: 2, detached: 0, reattached: 1 })
    const final = await api.instances.list({
      from: '2026-12-01',
      to: '2026-12-31',
      eventId: event.id
    })
    expect(final.map((i) => [i.date, i.detached])).toEqual([
      ['2026-12-06', false],
      ['2026-12-13', false],
      ['2026-12-20', false],
      ['2026-12-27', false]
    ])
    expect(final[2].id).toBe(dec20.id)
  })

  it('does not reconcile when only the name or time changes', async () => {
    const event = await weeklySundayEvent()
    const before = await api.instances.list({ from: '2026-12-01', to: '2026-12-31' })
    const { event: updated, change } = await api.events.update(
      event.id,
      { ...event, name: 'Morning Service', startTime: '09:30' },
      { today: TODAY }
    )
    expect(change).toEqual({ removed: 0, detached: 0, reattached: 0 })
    expect(updated).toMatchObject({ name: 'Morning Service', startTime: '09:30' })
    const after = await api.instances.list({ from: '2026-12-01', to: '2026-12-31' })
    expect(after.map((i) => i.id)).toEqual(before.map((i) => i.id))
    expect(after[0]).toMatchObject({ eventName: 'Morning Service', startTime: '09:30' })
  })

  it('deletes all dates with the event', async () => {
    const event = await weeklySundayEvent()
    await datesOf(event.id)
    await api.events.delete(event.id)
    expect(await api.instances.list({ from: '2026-12-01', to: '2026-12-31' })).toEqual([])
  })
})

describe('lineup', () => {
  it('lets a member hold several roles on one date', async () => {
    const event = await weeklySundayEvent()
    const [date] = await api.instances.list({
      from: '2026-12-06',
      to: '2026-12-06',
      eventId: event.id
    })
    const vocals = await roleId('Vocals')
    const guitar = await roleId('Acoustic Guitar')
    const alice = await api.members.create({ name: 'Alice', frequency: 2, roles: [] })
    const bob = await api.members.create({ name: 'Bob', frequency: 1, roles: [] })

    await api.lineup.setMemberRoles(date.id, alice.id, [guitar, vocals, vocals])
    await api.lineup.setMemberRoles(date.id, bob.id, [await roleId('Drums')])
    let detail = await api.instances.get(date.id)
    expect(detail.lineup).toEqual([
      {
        memberId: alice.id,
        memberName: 'Alice',
        roles: [
          { roleId: vocals, roleName: 'Vocals' },
          { roleId: guitar, roleName: 'Acoustic Guitar' }
        ]
      },
      {
        memberId: bob.id,
        memberName: 'Bob',
        roles: [{ roleId: expect.any(String), roleName: 'Drums' }]
      }
    ])

    await api.lineup.setMemberRoles(date.id, alice.id, [guitar])
    detail = await api.instances.get(date.id)
    expect(detail.lineup[0].roles.map((r) => r.roleName)).toEqual(['Acoustic Guitar'])

    await api.lineup.setMemberRoles(date.id, alice.id, [])
    await api.members.delete(bob.id)
    detail = await api.instances.get(date.id)
    expect(detail.lineup).toEqual([])
  })

  it('rejects unknown members and roles', async () => {
    const event = await weeklySundayEvent()
    const [date] = await api.instances.list({
      from: '2026-12-06',
      to: '2026-12-06',
      eventId: event.id
    })
    const alice = await api.members.create({ name: 'Alice', frequency: 2, roles: [] })
    await expectApiError(
      api.lineup.setMemberRoles(date.id, crypto.randomUUID(), [await roleId('Vocals')]),
      'NOT_FOUND'
    )
    await expectApiError(
      api.lineup.setMemberRoles(date.id, alice.id, [crypto.randomUUID()]),
      'NOT_FOUND'
    )
  })
})

describe('setlist', () => {
  it('adds, reorders and removes songs', async () => {
    const event = await weeklySundayEvent()
    const [date] = await api.instances.list({
      from: '2026-12-06',
      to: '2026-12-06',
      eventId: event.id
    })
    for (const title of ['One', 'Two', 'Three']) {
      const song = await api.songs.create({ title, artist: null, lyrics: '' })
      await api.setlist.add(date.id, song.id)
    }
    const titles = async () => (await api.instances.get(date.id)).setlist.map((s) => s.title)
    expect(await titles()).toEqual(['One', 'Two', 'Three'])

    let { setlist } = await api.instances.get(date.id)
    await api.setlist.move(setlist[2].id, 'up')
    expect(await titles()).toEqual(['One', 'Three', 'Two'])
    await api.setlist.move(setlist[0].id, 'up') // already first: no change
    expect(await titles()).toEqual(['One', 'Three', 'Two'])

    await api.setlist.remove(setlist[0].id)
    setlist = (await api.instances.get(date.id)).setlist
    expect(setlist.map((s) => [s.title, s.position])).toEqual([
      ['Three', 0],
      ['Two', 1]
    ])
    expect((await api.instances.list({ from: '2026-12-06', to: '2026-12-06' }))[0].songCount).toBe(
      2
    )
  })
})

describe('API surface', () => {
  it('implements every method in the schema map', () => {
    const full: BandmateApi = {
      ...createDataApi(() => db),
      projects: {
        listRecent: async () => [],
        create: async () => null,
        open: async () => null,
        close: async () => {},
        current: async () => null
      },
      files: { openAttachment: async () => {}, saveAttachmentAs: async () => false }
    }
    for (const method of API_METHODS) {
      const [namespace, name] = method.split('.') as [keyof BandmateApi, string]
      expect(typeof (full[namespace] as unknown as Record<string, unknown>)[name], method).toBe(
        'function'
      )
    }
  })
})

describe('project files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bandmate-test-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('creates and reopens a project file', async () => {
    const file = join(dir, 'church.bandmate')
    const created = createProjectFile(file, 'Grace Church')
    await createDataApi(() => created.db).songs.create({ title: 'Kept', artist: null, lyrics: '' })
    created.db.$client.close()

    const reopened = openProjectFile(file)
    expect(reopened.name).toBe('Grace Church')
    expect((await createDataApi(() => reopened.db).songs.list()).map((s) => s.title)).toEqual([
      'Kept'
    ])
    reopened.db.$client.close()
  })

  it('refuses files that are not Bandmate projects', () => {
    const plainDb = join(dir, 'other.sqlite')
    new Database(plainDb).exec('CREATE TABLE t (x)')
    expect(() => openProjectFile(plainDb)).toThrow(
      expect.objectContaining({ code: 'NOT_A_PROJECT' })
    )

    const junk = join(dir, 'junk.bandmate')
    writeFileSync(
      junk,
      'this is not a database, just some text that is long enough to have a header'
    )
    expect(() => openProjectFile(junk)).toThrow(expect.objectContaining({ code: 'NOT_A_PROJECT' }))
  })

  it('refuses projects from a newer version of the app', () => {
    const file = join(dir, 'future.bandmate')
    createProjectFile(file, 'Future').db.$client.close()
    const sqlite = new Database(file)
    sqlite.pragma('user_version = 999')
    sqlite.close()
    expect(() => openProjectFile(file)).toThrow(expect.objectContaining({ code: 'NEWER_VERSION' }))
  })
})
