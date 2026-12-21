import { Button } from '@mantine/core'
import { IconPencil, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { MAX_INSTANCE_RANGE_DAYS } from '@shared/constants'
import { addDays, daysBetween, localToday, maxDate } from '@shared/dates'
import { describeSchedule } from '@shared/recurrence'
import type { BandEvent } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useEvent, useInstances } from '../../api/queries'
import { confirmDelete } from '../../components/confirm'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import { InstanceList } from '../instances/InstanceList'
import { EventFormModal } from './EventFormModal'

const PAGE_DAYS = 8 * 7

export function EventPage() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  return (
    <QueryState query={event}>
      {/* Re-mount when the schedule changes so the date range starts from the new schedule. */}
      {(data) => (
        <EventDetail
          key={`${data.id}:${data.startDate}:${JSON.stringify(data.recurrence)}`}
          event={data}
        />
      )}
    </QueryState>
  )
}

function initialRange(event: BandEvent): { from: string; to: string } {
  if (!event.recurrence) return { from: event.startDate, to: event.startDate }
  const from = maxDate(localToday(), event.startDate)
  return { from, to: addDays(from, PAGE_DAYS - 1) }
}

function EventDetail({ event }: { event: BandEvent }) {
  const api = useApi()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [range, setRange] = useState(() => initialRange(event))
  const instances = useInstances({ ...range, eventId: event.id })
  const deleteEvent = useDataMutation(() => api.events.delete(event.id))

  const repeating = event.recurrence !== null
  const span = daysBetween(range.from, range.to)
  const canShowEarlier =
    repeating && range.from > event.startDate && span + PAGE_DAYS <= MAX_INSTANCE_RANGE_DAYS
  const canShowLater = repeating && span + PAGE_DAYS <= MAX_INSTANCE_RANGE_DAYS

  const onDelete = () =>
    confirmDelete({
      title: `Delete "${event.name}"?`,
      message:
        'This deletes the event and every one of its dates, including their lineups, songs and notes. It cannot be undone.',
      confirmLabel: 'Delete event',
      onConfirm: () => {
        navigate('/project/events')
        deleteEvent.mutate()
      }
    })

  return (
    <div className={layout.page}>
      <PageHeader
        back={{ to: '/project/events', label: 'Events' }}
        title={event.name}
        subtitle={`${describeSchedule(event)}${event.startTime ? ` · ${event.startTime}` : ''}`}
        actions={
          <>
            <Button
              variant="default"
              leftSection={<IconPencil size={18} />}
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
            <Button
              variant="light"
              color="red"
              leftSection={<IconTrash size={18} />}
              onClick={onDelete}
            >
              Delete
            </Button>
          </>
        }
      />

      {canShowEarlier && (
        <Button
          variant="subtle"
          className={layout.moreButton}
          onClick={() =>
            setRange((current) => ({
              ...current,
              from: maxDate(event.startDate, addDays(current.from, -PAGE_DAYS))
            }))
          }
        >
          Show earlier dates
        </Button>
      )}

      <QueryState query={instances}>
        {(list) =>
          list.length > 0 ? (
            <InstanceList instances={list} />
          ) : (
            <EmptyState
              title="No dates in this period"
              message={repeating ? 'Try showing later dates.' : 'This one-off event has no date.'}
            />
          )
        }
      </QueryState>

      {canShowLater && (
        <Button
          variant="default"
          className={layout.moreButton}
          loading={instances.isPlaceholderData}
          onClick={() =>
            setRange((current) => ({ ...current, to: addDays(current.to, PAGE_DAYS) }))
          }
        >
          Show later dates
        </Button>
      )}

      {editing && <EventFormModal event={event} onClose={() => setEditing(false)} />}
    </div>
  )
}
