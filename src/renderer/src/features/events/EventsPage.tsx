import { Anchor, Button, Table } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { describeSchedule } from '@shared/recurrence'
import { useEvents } from '../../api/queries'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import { EventFormModal } from './EventFormModal'
import classes from './EventsPage.module.css'

export function EventsPage() {
  const events = useEvents()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  return (
    <div className={layout.page}>
      <PageHeader
        title="Events"
        subtitle="Services and other gatherings the band plays at, one-off or repeating."
        actions={
          <Button leftSection={<IconPlus size={18} />} onClick={() => setCreating(true)}>
            New event
          </Button>
        }
      />
      <QueryState query={events}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title="No events yet"
              message="Create an event such as a weekly Sunday service. Each of its dates gets its own lineup, songs and notes."
            />
          ) : (
            <Table highlightOnHover className={classes.table}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Name</Table.Th>
                  <Table.Th>Schedule</Table.Th>
                  <Table.Th className={classes.timeColumn}>Time</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {list.map((event) => (
                  <Table.Tr
                    key={event.id}
                    className={layout.clickableRow}
                    onClick={() => navigate(`/project/events/${event.id}`)}
                  >
                    <Table.Td>
                      <Anchor
                        component={Link}
                        to={`/project/events/${event.id}`}
                        onClick={(clickEvent) => clickEvent.stopPropagation()}
                        className={classes.name}
                      >
                        {event.name}
                      </Anchor>
                    </Table.Td>
                    <Table.Td>{describeSchedule(event)}</Table.Td>
                    <Table.Td>{event.startTime ?? '—'}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )
        }
      </QueryState>
      {creating && (
        <EventFormModal
          onClose={() => setCreating(false)}
          onCreated={(event) => navigate(`/project/events/${event.id}`)}
        />
      )}
    </div>
  )
}
