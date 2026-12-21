import { Alert, Button } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router'
import layout from '../styles/layout.module.css'

/** Shown instead of a page that crashed while rendering. */
export function RouteError() {
  const error = useRouteError()
  const navigate = useNavigate()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error)

  return (
    <div className={layout.page}>
      <Alert color="red" title="Something went wrong on this page" icon={<IconAlertTriangle />}>
        <div className={layout.stack}>
          <span>{message}</span>
          <div className={layout.row}>
            <Button variant="default" onClick={() => navigate(-1)}>
              Go back
            </Button>
            <Button variant="default" onClick={() => navigate('/')}>
              Start screen
            </Button>
          </div>
        </div>
      </Alert>
    </div>
  )
}
