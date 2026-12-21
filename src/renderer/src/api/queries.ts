import { notifications } from '@mantine/notifications'
import {
  keepPreviousData,
  MutationCache,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import type { InstanceRange } from '@shared/schemas'
import type { ProjectInfo } from '@shared/types'
import { useApi } from './ApiProvider'

// Query keys. Everything stored in a project lives under 'data', so it can be refreshed
// (after any change) or dropped (when the project closes) in one go.
export const keys = {
  project: ['project'] as const,
  recentProjects: ['recentProjects'] as const,
  data: ['data'] as const,
  roles: ['data', 'roles'] as const,
  members: ['data', 'members'] as const,
  songs: ['data', 'songs'] as const,
  song: (songId: string) => ['data', 'song', songId] as const,
  attachments: (songId: string) => ['data', 'attachments', songId] as const,
  events: ['data', 'events'] as const,
  event: (eventId: string) => ['data', 'event', eventId] as const,
  instances: (range: InstanceRange) => ['data', 'instances', range] as const,
  instance: (instanceId: string) => ['data', 'instance', instanceId] as const
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // A single local user: data only changes through our own mutations, which refresh it.
      queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false }
    },
    mutationCache: new MutationCache({
      onError: (error) => {
        notifications.show({ color: 'red', title: 'Something went wrong', message: error.message })
      }
    })
  })
}

/** A change to project data. On success every project query is refreshed. */
export function useDataMutation<TArgs = void, TResult = unknown>(
  mutationFn: (args: TArgs) => Promise<TResult>
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.data })
  })
}

/** Call after opening, creating or closing a project. */
export function useProjectSwitched() {
  const queryClient = useQueryClient()
  return (project: ProjectInfo | null) => {
    queryClient.removeQueries({ queryKey: keys.data })
    queryClient.setQueryData(keys.project, project)
    void queryClient.invalidateQueries({ queryKey: keys.recentProjects })
  }
}

export function useProject() {
  const api = useApi()
  return useQuery({ queryKey: keys.project, queryFn: () => api.projects.current() })
}

export function useRecentProjects() {
  const api = useApi()
  return useQuery({ queryKey: keys.recentProjects, queryFn: () => api.projects.listRecent() })
}

export function useRoles() {
  const api = useApi()
  return useQuery({ queryKey: keys.roles, queryFn: () => api.roles.list() })
}

export function useMembers() {
  const api = useApi()
  return useQuery({ queryKey: keys.members, queryFn: () => api.members.list() })
}

export function useSongs() {
  const api = useApi()
  return useQuery({ queryKey: keys.songs, queryFn: () => api.songs.list() })
}

export function useSong(songId: string) {
  const api = useApi()
  return useQuery({ queryKey: keys.song(songId), queryFn: () => api.songs.get(songId) })
}

export function useAttachments(songId: string) {
  const api = useApi()
  return useQuery({
    queryKey: keys.attachments(songId),
    queryFn: () => api.attachments.list(songId)
  })
}

export function useEvents() {
  const api = useApi()
  return useQuery({ queryKey: keys.events, queryFn: () => api.events.list() })
}

export function useEvent(eventId: string) {
  const api = useApi()
  return useQuery({ queryKey: keys.event(eventId), queryFn: () => api.events.get(eventId) })
}

export function useInstances(range: InstanceRange) {
  const api = useApi()
  return useQuery({
    queryKey: keys.instances(range),
    queryFn: () => api.instances.list(range),
    // Keep showing the current dates while a wider range loads ("Show more").
    placeholderData: keepPreviousData
  })
}

export function useInstance(instanceId: string) {
  const api = useApi()
  return useQuery({
    queryKey: keys.instance(instanceId),
    queryFn: () => api.instances.get(instanceId)
  })
}
