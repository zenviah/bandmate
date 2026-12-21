import { Anchor, Button, Checkbox, Modal, NumberInput, Text, TextInput } from '@mantine/core'
import { useForm } from '@mantine/form'
import { Fragment } from 'react'
import { Link } from 'react-router'
import type { MemberInput } from '@shared/schemas'
import type { Member, Role } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation } from '../../api/queries'
import { toNumberOrNull } from '../../lib/format'
import layout from '../../styles/layout.module.css'
import classes from './Members.module.css'

interface RoleRow {
  roleId: string
  roleName: string
  selected: boolean
  proficiency: number | string
}

interface FormValues {
  name: string
  frequency: number | string
  roles: RoleRow[]
}

interface MemberFormModalProps {
  /** null when adding a new member */
  member: Member | null
  roles: Role[]
  onClose: () => void
}

export function MemberFormModal({ member, roles, onClose }: MemberFormModalProps) {
  const api = useApi()
  const form = useForm<FormValues>({
    mode: 'controlled',
    initialValues: {
      name: member?.name ?? '',
      frequency: member?.frequency ?? '',
      roles: roles.map((role) => {
        const current = member?.roles.find((entry) => entry.roleId === role.id)
        return {
          roleId: role.id,
          roleName: role.name,
          selected: current !== undefined,
          proficiency: current?.proficiency ?? ''
        }
      })
    },
    validate: { name: (value) => (value.trim() ? null : 'Enter a name') }
  })

  const save = useDataMutation((input: MemberInput) =>
    member ? api.members.update(member.id, input) : api.members.create(input)
  )

  const submit = (values: FormValues) =>
    save.mutate(
      {
        name: values.name.trim(),
        frequency: toNumberOrNull(values.frequency),
        roles: values.roles
          .filter((row) => row.selected)
          .map((row) => ({ roleId: row.roleId, proficiency: toNumberOrNull(row.proficiency) }))
      },
      { onSuccess: onClose }
    )

  return (
    <Modal
      opened
      onClose={onClose}
      title={member ? `Edit ${member.name}` : 'Add band member'}
      size="lg"
    >
      <form className={layout.stack} onSubmit={form.onSubmit(submit)}>
        <div className={classes.fields}>
          <TextInput label="Name" required data-autofocus {...form.getInputProps('name')} />
          <NumberInput
            label="Frequency"
            description="How often they'd like to play: any number you like."
            {...form.getInputProps('frequency')}
          />
        </div>

        <div className={layout.tightStack}>
          <Text className={classes.sectionLabel}>Roles they can perform</Text>
          {roles.length === 0 ? (
            <Text size="sm" className={layout.muted}>
              There are no roles yet.{' '}
              <Anchor component={Link} to="/project/roles" onClick={onClose}>
                Add roles first.
              </Anchor>
            </Text>
          ) : (
            <div className={classes.roleGrid} role="group" aria-label="Roles and proficiency">
              <Text className={classes.gridHeading}>Role</Text>
              <Text className={classes.gridHeading}>Proficiency</Text>
              {form.values.roles.map((row, index) => (
                <Fragment key={row.roleId}>
                  <Checkbox
                    label={row.roleName}
                    {...form.getInputProps(`roles.${index}.selected`, { type: 'checkbox' })}
                  />
                  <NumberInput
                    aria-label={`${row.roleName} proficiency`}
                    placeholder={row.selected ? 'e.g. 3' : '—'}
                    disabled={!row.selected}
                    size="xs"
                    {...form.getInputProps(`roles.${index}.proficiency`)}
                  />
                </Fragment>
              ))}
            </div>
          )}
        </div>

        <div className={layout.formActions}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {member ? 'Save changes' : 'Add member'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
