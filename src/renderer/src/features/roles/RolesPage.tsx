import { ActionIcon, Button, Text, TextInput } from '@mantine/core'
import { IconCheck, IconPencil, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { useState, type FormEvent } from 'react'
import type { Role } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useDataMutation, useRoles } from '../../api/queries'
import { confirmDelete } from '../../components/confirm'
import { EmptyState } from '../../components/EmptyState'
import { PageHeader } from '../../components/PageHeader'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import classes from './RolesPage.module.css'

export function RolesPage() {
  const api = useApi()
  const roles = useRoles()
  const [name, setName] = useState('')
  const create = useDataMutation((roleName: string) => api.roles.create({ name: roleName }))

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) create.mutate(name.trim(), { onSuccess: () => setName('') })
  }

  return (
    <div className={layout.page}>
      <PageHeader title="Roles" subtitle="Instruments and other jobs people can be rostered for." />
      <form className={classes.addForm} onSubmit={add}>
        <TextInput
          aria-label="New role name"
          placeholder="Add a role, e.g. Cello or Livestream"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          className={classes.addInput}
        />
        <Button
          type="submit"
          leftSection={<IconPlus size={18} />}
          disabled={!name.trim()}
          loading={create.isPending}
        >
          Add role
        </Button>
      </form>
      <QueryState query={roles}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              title="No roles yet"
              message="Add the instruments and jobs your band needs."
            />
          ) : (
            <ul className={classes.list}>
              {list.map((role) => (
                <RoleRow key={role.id} role={role} />
              ))}
            </ul>
          )
        }
      </QueryState>
    </div>
  )
}

function RoleRow({ role }: { role: Role }) {
  const api = useApi()
  const [draft, setDraft] = useState<string | null>(null)
  const rename = useDataMutation((newName: string) => api.roles.update(role.id, { name: newName }))
  const remove = useDataMutation(() => api.roles.delete(role.id))

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (draft?.trim()) rename.mutate(draft.trim(), { onSuccess: () => setDraft(null) })
  }

  if (draft !== null) {
    return (
      <li className={classes.item}>
        <form className={classes.renameForm} onSubmit={save}>
          <TextInput
            aria-label={`New name for ${role.name}`}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            autoFocus
            className={classes.renameInput}
          />
          <ActionIcon
            type="submit"
            variant="subtle"
            aria-label="Save name"
            loading={rename.isPending}
          >
            <IconCheck size={16} />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label="Cancel"
            onClick={() => setDraft(null)}
          >
            <IconX size={16} />
          </ActionIcon>
        </form>
      </li>
    )
  }

  return (
    <li className={classes.item}>
      <Text className={classes.name}>{role.name}</Text>
      <div className={layout.itemActions}>
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={`Rename ${role.name}`}
          onClick={() => setDraft(role.name)}
        >
          <IconPencil size={16} />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="red"
          aria-label={`Delete ${role.name}`}
          onClick={() =>
            confirmDelete({
              title: `Delete the "${role.name}" role?`,
              message:
                'It will also be removed from every member who has it and from every lineup. This cannot be undone.',
              onConfirm: () => remove.mutate()
            })
          }
        >
          <IconTrash size={16} />
        </ActionIcon>
      </div>
    </li>
  )
}
