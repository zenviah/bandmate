import { Anchor, Badge, Table, Text } from '@mantine/core'
import { IconNotes } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router'
import type { InstanceSummary } from '@shared/types'
import { formatDisplayDate, lineupSummary, plural } from '../../lib/format'
import layout from '../../styles/layout.module.css'
import classes from './InstanceList.module.css'

interface InstanceListProps {
  instances: InstanceSummary[]
  /** Show the event name column (when listing dates of several events). */
  showEvent?: boolean
}

/** A table of event dates with who is rostered and how many songs are chosen. */
export function InstanceList({ instances, showEvent = false }: InstanceListProps) {
  const navigate = useNavigate()
  return (
    <Table highlightOnHover className={classes.table}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th className={classes.dateColumn}>Date</Table.Th>
          <Table.Th className={classes.timeColumn}>Time</Table.Th>
          {showEvent && <Table.Th>Event</Table.Th>}
          <Table.Th>Lineup</Table.Th>
          <Table.Th className={classes.songsColumn}>Songs</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {instances.map((instance) => (
          <Table.Tr
            key={instance.id}
            className={
              instance.skipped ? `${layout.clickableRow} ${classes.skipped}` : layout.clickableRow
            }
            onClick={() => navigate(`/project/dates/${instance.id}`)}
          >
            <Table.Td>
              <Anchor
                component={Link}
                to={`/project/dates/${instance.id}`}
                onClick={(event) => event.stopPropagation()}
                className={classes.dateLink}
              >
                {formatDisplayDate(instance.date)}
              </Anchor>
              <div className={layout.badges}>
                {instance.skipped && (
                  <Badge size="xs" variant="light" color="gray">
                    Skipped
                  </Badge>
                )}
                {instance.detached && (
                  <Badge size="xs" variant="light" color="yellow">
                    Off schedule
                  </Badge>
                )}
              </div>
            </Table.Td>
            <Table.Td>{instance.startTime ?? '—'}</Table.Td>
            {showEvent && <Table.Td>{instance.eventName}</Table.Td>}
            <Table.Td>
              {instance.lineup.length > 0 ? (
                <Text size="sm">{lineupSummary(instance.lineup)}</Text>
              ) : (
                <Text size="sm" className={layout.muted}>
                  Nobody rostered
                </Text>
              )}
            </Table.Td>
            <Table.Td>
              <span className={classes.songsCell}>
                {instance.songCount > 0 ? plural(instance.songCount, 'song') : '—'}
                {instance.hasNotes && (
                  <IconNotes size={16} className={classes.notesIcon} aria-label="Has notes" />
                )}
              </span>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}
