import { Button } from '@mantine/core'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { MAX_INSTANCE_RANGE_DAYS } from '@shared/constants'
import { addDays, formatDisplayDate, localToday } from '@shared/dates'
import { useEvents, useInstances } from '../../api/queries'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import { InstanceList } from '../instances/InstanceList'

const WEEKS_PER_PAGE = 8

/** Home page of a project: every event's dates from today onwards. */
export function UpcomingPage() {
  const navigate = useNavigate()
  const today = useMemo(() => localToday(), [])
  const [weeks, setWeeks] = useState(WEEKS_PER_PAGE)
  const range = { from: today, to: addDays(today, weeks * 7 - 1) }
  const instances = useInstances(range)
  const events = useEvents()
  const canShowMore = (weeks + WEEKS_PER_PAGE) * 7 <= MAX_INSTANCE_RANGE_DAYS

  return (
    <div className={layout.page}>
      <PageHeader
        title="Upcoming"
        subtitle={`${formatDisplayDate(range.from)} – ${formatDisplayDate(range.to)}`}
      />
      <QueryState query={instances}>
        {(list) =>
          list.length > 0 ? (
            <InstanceList instances={list} showEvent />
          ) : events.data?.length === 0 ? (
            <EmptyState
              title="No events yet"
              message="Create an event, such as a weekly Sunday service, and its dates will appear here."
              action={<Button onClick={() => navigate('/project/events')}>Go to Events</Button>}
            />
          ) : (
            <EmptyState title="Nothing scheduled" message="No event dates fall in this period." />
          )
        }
      </QueryState>
      {canShowMore && (
        <Button
          variant="default"
          className={layout.moreButton}
          loading={instances.isPlaceholderData}
          onClick={() => setWeeks((current) => current + WEEKS_PER_PAGE)}
        >
          Show {WEEKS_PER_PAGE} more weeks
        </Button>
      )}
    </div>
  )
}
