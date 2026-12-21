import { Button, Modal, Text, TextInput, Title, UnstyledButton } from '@mantine/core'
import { IconFolderOpen, IconMusic, IconPlus } from '@tabler/icons-react'
import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import type { ProjectInfo } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { useProject, useProjectSwitched, useRecentProjects } from '../../api/queries'
import classes from './StartScreen.module.css'

export function StartScreen() {
  const api = useApi()
  const navigate = useNavigate()
  const project = useProject()
  const recent = useRecentProjects()
  const projectSwitched = useProjectSwitched()
  const [creating, setCreating] = useState(false)

  const opened = (info: ProjectInfo | null) => {
    if (!info) return // the user cancelled the file dialog
    projectSwitched(info)
    navigate('/project/upcoming')
  }
  const open = useMutation({
    mutationFn: (path?: string) => api.projects.open({ path }),
    onSuccess: opened
  })
  const create = useMutation({
    mutationFn: (name: string) => api.projects.create({ name }),
    onSuccess: (info) => {
      if (info) setCreating(false)
      opened(info)
    }
  })

  if (project.data) return <Navigate to="/project/upcoming" replace />

  return (
    <main className={classes.screen}>
      <div className={classes.panel}>
        <header className={classes.hero}>
          <IconMusic size={40} className={classes.logo} aria-hidden />
          <Title order={1} className={classes.title}>
            Bandmate
          </Title>
          <Text className={classes.tagline}>Rosters, songs and setlists for your band.</Text>
        </header>

        <div className={classes.actions}>
          <Button leftSection={<IconPlus size={18} />} onClick={() => setCreating(true)}>
            New project
          </Button>
          <Button
            variant="default"
            leftSection={<IconFolderOpen size={18} />}
            loading={open.isPending}
            onClick={() => open.mutate(undefined)}
          >
            Open project…
          </Button>
        </div>

        {recent.data && recent.data.length > 0 && (
          <section className={classes.recent} aria-labelledby="recent-projects">
            <Title order={2} id="recent-projects" className={classes.recentTitle}>
              Recent projects
            </Title>
            <ul className={classes.recentList}>
              {recent.data.map((entry) => (
                <li key={entry.path}>
                  <UnstyledButton
                    className={classes.recentItem}
                    onClick={() => open.mutate(entry.path)}
                    disabled={open.isPending}
                  >
                    <span className={classes.recentName}>{entry.name}</span>
                    <span className={classes.recentPath}>{entry.path}</span>
                  </UnstyledButton>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <NewProjectModal
        opened={creating}
        loading={create.isPending}
        onClose={() => setCreating(false)}
        onCreate={(name) => create.mutate(name)}
      />
    </main>
  )
}

interface NewProjectModalProps {
  opened: boolean
  loading: boolean
  onClose: () => void
  onCreate: (name: string) => void
}

function NewProjectModal({ opened, loading, onClose, onCreate }: NewProjectModalProps) {
  const [name, setName] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) onCreate(name.trim())
  }
  return (
    <Modal opened={opened} onClose={onClose} title="New project">
      <form onSubmit={submit} className={classes.form}>
        <TextInput
          label="Project name"
          description="For example your church or band. Next you'll choose where to save the file."
          placeholder="Grace Church Band"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          data-autofocus
          required
        />
        <div className={classes.formActions}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading} disabled={!name.trim()}>
            Choose location & create
          </Button>
        </div>
      </form>
    </Modal>
  )
}
