import { Anchor, Button, Checkbox, Modal, Select, Text } from '@mantine/core'
import { useState } from 'react'
import { Link } from 'react-router'
import type { InstanceDetail, Member, Role } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation } from '../../api/queries'
import layout from '../../styles/layout.module.css'
import classes from './InstancePage.module.css'

interface LineupMemberModalProps {
  instance: InstanceDetail
  members: Member[]
  roles: Role[]
  /** null when adding someone new to the lineup */
  initialMemberId: string | null
  onClose: () => void
}

/** Pick a member and tick one or more roles they will cover on this date. */
export function LineupMemberModal({
  instance,
  members,
  roles,
  initialMemberId,
  onClose
}: LineupMemberModalProps) {
  const api = useApi()
  const [memberId, setMemberId] = useState<string | null>(initialMemberId)
  const rolesInLineup = (id: string | null) =>
    instance.lineup.find((entry) => entry.memberId === id)?.roles.map((role) => role.roleId) ?? []
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(() =>
    rolesInLineup(initialMemberId)
  )

  const member = members.find((candidate) => candidate.id === memberId)
  const theirRoleIds = new Set(member?.roles.map((role) => role.roleId))
  const otherRoles = roles.filter((role) => !theirRoleIds.has(role.id))
  const available = members.filter(
    (candidate) =>
      candidate.id === initialMemberId ||
      !instance.lineup.some((entry) => entry.memberId === candidate.id)
  )

  const save = useDataMutation(() =>
    api.lineup.setMemberRoles(instance.id, memberId as string, selectedRoleIds)
  )

  return (
    <Modal
      opened
      onClose={onClose}
      title={initialMemberId && member ? `${member.name}'s roles` : 'Add to the lineup'}
    >
      <div className={layout.stack}>
        {members.length === 0 ? (
          <Text>
            There are no band members yet.{' '}
            <Anchor component={Link} to="/project/members">
              Add some on the Members page.
            </Anchor>
          </Text>
        ) : (
          !initialMemberId && (
            <Select
              label="Band member"
              placeholder="Choose someone"
              searchable
              data={available.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
              value={memberId}
              onChange={(value) => {
                setMemberId(value)
                setSelectedRoleIds(rolesInLineup(value))
              }}
              nothingFoundMessage="Nobody matches (members already in the lineup are not listed)"
              data-autofocus
            />
          )
        )}

        {member && (
          <Checkbox.Group
            label="Roles on this date"
            description="Tick every role they will cover, e.g. Vocals and Acoustic Guitar."
            value={selectedRoleIds}
            onChange={setSelectedRoleIds}
          >
            <div className={classes.roleGroups}>
              {member.roles.length > 0 && (
                <div className={layout.tightStack}>
                  <Text className={classes.groupLabel}>Their roles</Text>
                  {member.roles.map((role) => (
                    <Checkbox
                      key={role.roleId}
                      value={role.roleId}
                      label={
                        role.proficiency === null
                          ? role.roleName
                          : `${role.roleName} (proficiency ${role.proficiency})`
                      }
                    />
                  ))}
                </div>
              )}
              {otherRoles.length > 0 && (
                <div className={layout.tightStack}>
                  <Text className={classes.groupLabel}>
                    {member.roles.length > 0 ? 'Other roles' : 'Roles'}
                  </Text>
                  {otherRoles.map((role) => (
                    <Checkbox key={role.id} value={role.id} label={role.name} />
                  ))}
                </div>
              )}
            </div>
          </Checkbox.Group>
        )}

        <div className={layout.formActions}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!memberId || selectedRoleIds.length === 0}
            loading={save.isPending}
            onClick={() => save.mutate(undefined, { onSuccess: onClose })}
          >
            Save
          </Button>
        </div>
      </div>
    </Modal>
  )
}
