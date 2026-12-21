import { AppShell, Button, NavLink, Text } from '@mantine/core'
import {
  IconCalendarEvent,
  IconCalendarWeek,
  IconMusic,
  IconTags,
  IconUsers,
  type Icon
} from '@tabler/icons-react'
import { useMutation } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { useApi } from '../api/ApiProvider'
import { useProject, useProjectSwitched } from '../api/queries'
import { QueryState } from '../components/QueryState'
import classes from './ProjectLayout.module.css'

const NAV_ITEMS: Array<{ to: string; label: string; icon: Icon }> = [
  { to: '/project/upcoming', label: 'Upcoming', icon: IconCalendarWeek },
  { to: '/project/events', label: 'Events', icon: IconCalendarEvent },
  { to: '/project/songs', label: 'Songs', icon: IconMusic },
  { to: '/project/members', label: 'Members', icon: IconUsers },
  { to: '/project/roles', label: 'Roles', icon: IconTags }
]

export function ProjectLayout() {
  const project = useProject()

  useEffect(() => {
    document.title = project.data ? `${project.data.name} – Bandmate` : 'Bandmate'
    return () => {
      document.title = 'Bandmate'
    }
  }, [project.data])

  return (
    <QueryState query={project}>
      {(info) =>
        info ? <ProjectShell name={info.name} path={info.path} /> : <Navigate to="/" replace />
      }
    </QueryState>
  )
}

function ProjectShell({ name, path }: { name: string; path: string }) {
  const api = useApi()
  const location = useLocation()
  const navigate = useNavigate()
  const projectSwitched = useProjectSwitched()
  const close = useMutation({
    mutationFn: () => api.projects.close(),
    onSuccess: () => {
      projectSwitched(null)
      navigate('/')
    }
  })

  return (
    <AppShell navbar={{ width: 'var(--app-navbar-width)', breakpoint: 'xs' }}>
      <AppShell.Navbar className={classes.navbar}>
        <div className={classes.brand}>
          <IconMusic size={22} aria-hidden />
          <span>Bandmate</span>
        </div>
        <nav className={classes.nav} aria-label="Sections">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              component={Link}
              to={item.to}
              label={item.label}
              leftSection={<item.icon size={18} aria-hidden />}
              active={location.pathname.startsWith(item.to)}
              className={classes.navLink}
            />
          ))}
        </nav>
        <div className={classes.projectBox}>
          <Text className={classes.projectName} title={path}>
            {name}
          </Text>
          <Text className={classes.projectPath} title={path}>
            {/* LRM marks keep slashes in place inside the right-to-left truncation (see CSS). */}
            {`\u200e${path}\u200e`}
          </Text>
          <Button
            variant="default"
            size="xs"
            loading={close.isPending}
            onClick={() => close.mutate()}
          >
            Close project
          </Button>
        </div>
      </AppShell.Navbar>
      <AppShell.Main className={classes.main}>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  )
}
