import { Anchor, Button, Modal, Table, TextInput } from '@mantine/core'
import { IconPlus, IconSearch } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useSongs } from '../../api/queries'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import classes from './Songs.module.css'

export function SongsPage() {
  const songs = useSongs()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const needle = search.trim().toLowerCase()

  return (
    <div className={layout.page}>
      <PageHeader
        title="Songs"
        subtitle="Your song library, with lyrics and files such as chord charts."
        actions={
          <Button leftSection={<IconPlus size={18} />} onClick={() => setCreating(true)}>
            New song
          </Button>
        }
      />
      <QueryState query={songs}>
        {(list) => {
          if (list.length === 0) {
            return (
              <EmptyState
                title="No songs yet"
                message="Add songs to choose them for event dates and keep their lyrics and charts in one place."
              />
            )
          }
          const filtered = list.filter((song) =>
            `${song.title} ${song.artist ?? ''}`.toLowerCase().includes(needle)
          )
          return (
            <div className={layout.stack}>
              <TextInput
                aria-label="Search songs"
                placeholder="Search by title or artist"
                leftSection={<IconSearch size={16} />}
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                className={classes.search}
              />
              {filtered.length === 0 ? (
                <EmptyState title="No matching songs" />
              ) : (
                <Table highlightOnHover className={classes.table}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Title</Table.Th>
                      <Table.Th>Artist / author</Table.Th>
                      <Table.Th className={classes.filesColumn}>Files</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {filtered.map((song) => (
                      <Table.Tr
                        key={song.id}
                        className={layout.clickableRow}
                        onClick={() => navigate(`/project/songs/${song.id}`)}
                      >
                        <Table.Td>
                          <Anchor
                            component={Link}
                            to={`/project/songs/${song.id}`}
                            onClick={(event) => event.stopPropagation()}
                            className={classes.title}
                          >
                            {song.title}
                          </Anchor>
                        </Table.Td>
                        <Table.Td>{song.artist ?? '—'}</Table.Td>
                        <Table.Td>{song.attachmentCount || '—'}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </div>
          )
        }}
      </QueryState>
      {creating && (
        <NewSongModal
          onClose={() => setCreating(false)}
          onCreated={(songId) => navigate(`/project/songs/${songId}`)}
        />
      )}
    </div>
  )
}

function NewSongModal({
  onClose,
  onCreated
}: {
  onClose: () => void
  onCreated: (songId: string) => void
}) {
  const api = useApi()
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const create = useDataMutation(() =>
    api.songs.create({ title: title.trim(), artist: artist.trim() || null, lyrics: '' })
  )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return
    create.mutate(undefined, { onSuccess: (song) => onCreated(song.id) })
  }
  return (
    <Modal opened onClose={onClose} title="New song">
      <form className={layout.stack} onSubmit={submit}>
        <TextInput
          label="Title"
          required
          data-autofocus
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <TextInput
          label="Artist / author"
          description="Optional"
          value={artist}
          onChange={(event) => setArtist(event.currentTarget.value)}
        />
        <div className={layout.formActions}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!title.trim()} loading={create.isPending}>
            Create song
          </Button>
        </div>
      </form>
    </Modal>
  )
}
