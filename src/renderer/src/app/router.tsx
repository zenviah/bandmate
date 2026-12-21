import { createHashRouter, Navigate } from 'react-router'
import { EventPage } from '../features/events/EventPage'
import { EventsPage } from '../features/events/EventsPage'
import { InstancePage } from '../features/instances/InstancePage'
import { MembersPage } from '../features/members/MembersPage'
import { RolesPage } from '../features/roles/RolesPage'
import { SongPage } from '../features/songs/SongPage'
import { SongsPage } from '../features/songs/SongsPage'
import { StartScreen } from '../features/start/StartScreen'
import { UpcomingPage } from '../features/upcoming/UpcomingPage'
import { ProjectLayout } from './ProjectLayout'
import { RouteError } from './RouteError'

// Hash routing works from a file:// page (desktop). A web build could switch to createBrowserRouter.
export const router = createHashRouter([
  { path: '/', element: <StartScreen />, errorElement: <RouteError /> },
  {
    path: '/project',
    element: <ProjectLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="upcoming" replace /> },
      { path: 'upcoming', element: <UpcomingPage /> },
      { path: 'events', element: <EventsPage /> },
      { path: 'events/:eventId', element: <EventPage /> },
      { path: 'dates/:instanceId', element: <InstancePage /> },
      { path: 'songs', element: <SongsPage /> },
      { path: 'songs/:songId', element: <SongPage /> },
      { path: 'members', element: <MembersPage /> },
      { path: 'roles', element: <RolesPage /> }
    ]
  },
  { path: '*', element: <Navigate to="/" replace /> }
])
