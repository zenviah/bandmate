import { Button, Textarea, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import type { InstanceDetail } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation } from '../../api/queries'
import layout from '../../styles/layout.module.css'

export function NotesSection({ instance }: { instance: InstanceDetail }) {
  const api = useApi()
  const [notes, setNotes] = useState(instance.notes)
  const save = useDataMutation((value: string) => api.instances.setNotes(instance.id, value))
  const changed = notes !== instance.notes

  return (
    <section className={layout.card} aria-labelledby="notes-title">
      <div className={layout.cardHeader}>
        <Title order={3} id="notes-title" className={layout.cardTitle}>
          Notes
        </Title>
      </div>
      <Textarea
        aria-label="Notes for this date"
        placeholder="Rehearsal times, who's bringing what, run sheet…"
        autosize
        minRows={4}
        value={notes}
        onChange={(event) => setNotes(event.currentTarget.value)}
      />
      <div className={layout.formActions}>
        <Button
          disabled={!changed}
          loading={save.isPending}
          onClick={() =>
            save.mutate(notes, {
              onSuccess: () => notifications.show({ color: 'green', message: 'Notes saved' })
            })
          }
        >
          Save notes
        </Button>
      </div>
    </section>
  )
}
