import { ActionIcon, Badge, Button, Text, Title } from '@mantine/core'
import { IconPencil, IconUserPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import type { InstanceDetail } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useMembers, useRoles } from '../../api/queries'
import layout from '../../styles/layout.module.css'
import classes from './InstancePage.module.css'
import { LineupMemberModal } from './LineupMemberModal'

export function LineupSection({ instance }: { instance: InstanceDetail }) {
  const api = useApi()
  const members = useMembers()
  const roles = useRoles()
  // null = closed; { memberId: null } = adding someone; { memberId } = editing their roles
  const [editing, setEditing] = useState<{ memberId: string | null } | null>(null)
  const remove = useDataMutation((memberId: string) =>
    api.lineup.setMemberRoles(instance.id, memberId, [])
  )

  return (
    <section className={layout.card} aria-labelledby="lineup-title">
      <div className={layout.cardHeader}>
        <Title order={3} id="lineup-title" className={layout.cardTitle}>
          Lineup
        </Title>
        <Button
          size="xs"
          leftSection={<IconUserPlus size={16} />}
          onClick={() => setEditing({ memberId: null })}
        >
          Add member
        </Button>
      </div>

      {instance.lineup.length === 0 ? (
        <Text className={layout.muted}>Nobody is rostered for this date yet.</Text>
      ) : (
        <ul className={classes.list}>
          {instance.lineup.map((entry) => (
            <li key={entry.memberId} className={classes.listItem}>
              <div className={classes.itemMain}>
                <Text className={classes.itemTitle}>{entry.memberName}</Text>
                <div className={layout.badges}>
                  {entry.roles.map((role) => (
                    <Badge key={role.roleId} variant="light" className={layout.roleBadge}>
                      {role.roleName}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className={layout.itemActions}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Change ${entry.memberName}'s roles`}
                  onClick={() => setEditing({ memberId: entry.memberId })}
                >
                  <IconPencil size={16} />
                </ActionIcon>
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label={`Remove ${entry.memberName} from the lineup`}
                  onClick={() => remove.mutate(entry.memberId)}
                >
                  <IconX size={16} />
                </ActionIcon>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && members.data && roles.data && (
        <LineupMemberModal
          instance={instance}
          members={members.data}
          roles={roles.data}
          initialMemberId={editing.memberId}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  )
}
