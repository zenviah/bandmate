import { Alert, Button } from '@mantine/core'
import { IconCalendarOff, IconCalendarPlus, IconInfoCircle } from '@tabler/icons-react'
import { useParams } from 'react-router'
import type { InstanceDetail } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useInstance } from '../../api/queries'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import { formatLongDate } from '../../lib/format'
import layout from '../../styles/layout.module.css'
import { LineupSection } from './LineupSection'
import { NotesSection } from './NotesSection'
import { SetlistSection } from './SetlistSection'

/** One date of an event: who plays what, which songs, and notes. */
export function InstancePage() {
  const { instanceId = '' } = useParams()
  const instance = useInstance(instanceId)
  return (
    <QueryState query={instance}>{(detail) => <InstanceDetailView instance={detail} />}</QueryState>
  )
}

function InstanceDetailView({ instance }: { instance: InstanceDetail }) {
  const api = useApi()
  const setSkipped = useDataMutation((skipped: boolean) =>
    api.instances.setSkipped(instance.id, skipped)
  )

  return (
    <div className={layout.page}>
      <PageHeader
        back={{ to: `/project/events/${instance.eventId}`, label: instance.eventName }}
        title={formatLongDate(instance.date)}
        subtitle={[instance.eventName, instance.startTime].filter(Boolean).join(' · ')}
        actions={
          <Button
            variant="default"
            leftSection={
              instance.skipped ? <IconCalendarPlus size={18} /> : <IconCalendarOff size={18} />
            }
            loading={setSkipped.isPending}
            onClick={() => setSkipped.mutate(!instance.skipped)}
          >
            {instance.skipped ? 'Restore this date' : 'Skip this date'}
          </Button>
        }
      />
      {instance.skipped && (
        <Alert color="gray" icon={<IconCalendarOff />} title="This date is skipped">
          It stays in the list (marked as skipped) so it isn&apos;t scheduled again. Restore it at
          any time.
        </Alert>
      )}
      {instance.detached && (
        <Alert color="yellow" icon={<IconInfoCircle />} title="No longer on the event's schedule">
          The event&apos;s schedule was changed after this date was planned. It was kept because it
          has a lineup, songs or notes.
        </Alert>
      )}
      <div className={layout.columns}>
        <LineupSection instance={instance} />
        <SetlistSection instance={instance} />
      </div>
      <NotesSection key={instance.id} instance={instance} />
    </div>
  )
}
