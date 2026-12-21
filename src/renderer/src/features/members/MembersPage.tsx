import { ActionIcon, Badge, Button, Table, Text } from '@mantine/core'
import { IconPencil, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useState } from 'react'
import type { Member } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useMembers, useRoles } from '../../api/queries'
import { confirmDelete } from '../../components/confirm'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import { MemberFormModal } from './MemberFormModal'
import classes from './Members.module.css'

export function MembersPage() {
  const api = useApi()
  const members = useMembers()
  const roles = useRoles()
  // null = closed, 'new' = adding, a member = editing
  const [editing, setEditing] = useState<Member | 'new' | null>(null)
  const remove = useDataMutation((memberId: string) => api.members.delete(memberId))

  return (
    <div className={layout.page}>
      <PageHeader
        title="Members"
        subtitle="Who is in the band, what they can do, and how often they'd like to play."
        actions={
          <Button leftSection={<IconUserPlus size={18} />} onClick={() => setEditing('new')}>
            Add member
          </Button>
        }
      />
      <QueryState query={members}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title="No band members yet"
              message="Add people with the roles they can perform (Vocals, Drums, Sound, ...) and a proficiency for each."
            />
          ) : (
            <Table className={classes.table}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Name</Table.Th>
                  <Table.Th className={classes.frequencyColumn}>Frequency</Table.Th>
                  <Table.Th>Roles (proficiency)</Table.Th>
                  <Table.Th className={classes.actionsColumn}>
                    <span className={classes.visuallyHidden}>Actions</span>
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {list.map((member) => (
                  <Table.Tr key={member.id}>
                    <Table.Td>
                      <Text className={classes.name}>{member.name}</Text>
                    </Table.Td>
                    <Table.Td>{member.frequency ?? '—'}</Table.Td>
                    <Table.Td>
                      {member.roles.length === 0 ? (
                        <Text size="sm" className={layout.muted}>
                          No roles yet
                        </Text>
                      ) : (
                        <div className={layout.badges}>
                          {member.roles.map((role) => (
                            <Badge key={role.roleId} variant="light" className={layout.roleBadge}>
                              {role.roleName}
                              {role.proficiency !== null && (
                                <span className={classes.proficiency}>{role.proficiency}</span>
                              )}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <div className={layout.itemActions}>
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          aria-label={`Edit ${member.name}`}
                          onClick={() => setEditing(member)}
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={`Delete ${member.name}`}
                          onClick={() =>
                            confirmDelete({
                              title: `Delete ${member.name}?`,
                              message:
                                'They will also be removed from every lineup they are in. This cannot be undone.',
                              onConfirm: () => remove.mutate(member.id)
                            })
                          }
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </div>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )
        }
      </QueryState>
      {editing && roles.data && (
        <MemberFormModal
          member={editing === 'new' ? null : editing}
          roles={roles.data}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
