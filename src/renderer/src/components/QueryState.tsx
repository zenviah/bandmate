import { Alert, Loader } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import layout from '../styles/layout.module.css'

interface QueryStateProps<T> {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
}

/** Shows a spinner while loading, an error if loading failed, otherwise renders the data. */
export function QueryState<T>({ query, children }: QueryStateProps<T>) {
  if (query.isPending) {
    return (
      <div className={layout.centered}>
        <Loader size="sm" aria-label="Loading" />
      </div>
    )
  }
  if (query.isError) {
    return (
      <Alert color="red" title="This could not be loaded" icon={<IconAlertTriangle />}>
        {query.error.message}
      </Alert>
    )
  }
  return <>{children(query.data)}</>
}
