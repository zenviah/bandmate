import { Text } from '@mantine/core'
import type { ReactNode } from 'react'
import classes from './EmptyState.module.css'

interface EmptyStateProps {
  title: string
  message?: ReactNode
  action?: ReactNode
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className={classes.empty}>
      <Text className={classes.title}>{title}</Text>
      {message && <Text className={classes.message}>{message}</Text>}
      {action}
    </div>
  )
}
