import { ActionIcon, Anchor, Select, Text, Title } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconX } from '@tabler/icons-react'
import { Link } from 'react-router'
import type { MoveDirection } from '@shared/schemas'
import type { InstanceDetail } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useSongs } from '../../api/queries'
import layout from '../../styles/layout.module.css'
import classes from './InstancePage.module.css'

export function SetlistSection({ instance }: { instance: InstanceDetail }) {
  const api = useApi()
  const songs = useSongs()
  const add = useDataMutation((songId: string) => api.setlist.add(instance.id, songId))
  const move = useDataMutation(
    ({ itemId, direction }: { itemId: string; direction: MoveDirection }) =>
      api.setlist.move(itemId, direction)
  )
  const remove = useDataMutation((itemId: string) => api.setlist.remove(itemId))
  const lastIndex = instance.setlist.length - 1

  return (
    <section className={layout.card} aria-labelledby="songs-title">
      <div className={layout.cardHeader}>
        <Title order={3} id="songs-title" className={layout.cardTitle}>
          Songs
        </Title>
      </div>

      {instance.setlist.length === 0 ? (
        <Text className={layout.muted}>No songs chosen yet.</Text>
      ) : (
        <ol className={classes.list}>
          {instance.setlist.map((item, index) => (
            <li key={item.id} className={classes.listItem}>
              <span className={classes.position}>{index + 1}</span>
              <div className={classes.itemMain}>
                <Anchor
                  component={Link}
                  to={`/project/songs/${item.songId}`}
                  className={classes.itemTitle}
                >
                  {item.title}
                </Anchor>
                {item.artist && (
                  <Text size="sm" className={layout.muted}>
                    {item.artist}
                  </Text>
                )}
              </div>
              <div className={layout.itemActions}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Move ${item.title} up`}
                  disabled={index === 0 || move.isPending}
                  onClick={() => move.mutate({ itemId: item.id, direction: 'up' })}
                >
                  <IconArrowUp size={16} />
                </ActionIcon>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Move ${item.title} down`}
                  disabled={index === lastIndex || move.isPending}
                  onClick={() => move.mutate({ itemId: item.id, direction: 'down' })}
                >
                  <IconArrowDown size={16} />
                </ActionIcon>
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label={`Remove ${item.title}`}
                  onClick={() => remove.mutate(item.id)}
                >
                  <IconX size={16} />
                </ActionIcon>
              </div>
            </li>
          ))}
        </ol>
      )}

      <Select
        aria-label="Add a song"
        placeholder={songs.data?.length === 0 ? 'Add songs on the Songs page first' : 'Add a song…'}
        searchable
        disabled={songs.data?.length === 0}
        data={(songs.data ?? []).map((song) => ({
          value: song.id,
          label: song.artist ? `${song.title} — ${song.artist}` : song.title
        }))}
        value={null}
        onChange={(songId) => {
          if (songId) add.mutate(songId)
        }}
        nothingFoundMessage="No matching songs"
      />
    </section>
  )
}
