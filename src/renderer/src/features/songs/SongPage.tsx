import { Button, Textarea, TextInput } from '@mantine/core'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { IconTrash } from '@tabler/icons-react'
import { useNavigate, useParams } from 'react-router'
import type { Song } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useSong } from '../../api/queries'
import { confirmDelete } from '../../components/confirm'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import { AttachmentsSection } from './AttachmentsSection'
import classes from './Songs.module.css'

export function SongPage() {
  const { songId = '' } = useParams()
  const song = useSong(songId)
  return <QueryState query={song}>{(data) => <SongEditor key={data.id} song={data} />}</QueryState>
}

interface SongFormValues {
  title: string
  artist: string
  lyrics: string
}

function SongEditor({ song }: { song: Song }) {
  const api = useApi()
  const navigate = useNavigate()
  const form = useForm<SongFormValues>({
    mode: 'controlled',
    initialValues: { title: song.title, artist: song.artist ?? '', lyrics: song.lyrics },
    validate: { title: (value) => (value.trim() ? null : 'A song needs a title') }
  })
  const save = useDataMutation((values: SongFormValues) =>
    api.songs.update(song.id, {
      title: values.title.trim(),
      artist: values.artist.trim() || null,
      lyrics: values.lyrics
    })
  )
  const deleteSong = useDataMutation(() => api.songs.delete(song.id))

  const onDelete = () =>
    confirmDelete({
      title: `Delete "${song.title}"?`,
      message:
        'This deletes the song and its files, and removes it from every setlist it appears in. It cannot be undone.',
      confirmLabel: 'Delete song',
      onConfirm: () => {
        navigate('/project/songs')
        deleteSong.mutate()
      }
    })

  return (
    <div className={layout.page}>
      <PageHeader
        back={{ to: '/project/songs', label: 'Songs' }}
        title={song.title}
        subtitle={song.artist ?? undefined}
        actions={
          <Button
            variant="light"
            color="red"
            leftSection={<IconTrash size={18} />}
            onClick={onDelete}
          >
            Delete
          </Button>
        }
      />

      <form
        className={layout.card}
        onSubmit={form.onSubmit((values) =>
          save.mutate(values, {
            onSuccess: () => {
              form.resetDirty(values)
              notifications.show({ color: 'green', message: 'Song saved' })
            }
          })
        )}
      >
        <div className={classes.fields}>
          <TextInput label="Title" required {...form.getInputProps('title')} />
          <TextInput label="Artist / author" {...form.getInputProps('artist')} />
        </div>
        <Textarea
          label="Lyrics"
          autosize
          minRows={10}
          classNames={{ input: classes.lyrics }}
          {...form.getInputProps('lyrics')}
        />
        <div className={layout.formActions}>
          <Button type="submit" disabled={!form.isDirty()} loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>

      <AttachmentsSection songId={song.id} />
    </div>
  )
}
