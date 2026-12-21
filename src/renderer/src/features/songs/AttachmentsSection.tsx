import { ActionIcon, Button, FileButton, Text, Title, Tooltip } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconDownload,
  IconExternalLink,
  IconFile,
  IconPaperclip,
  IconTrash
} from '@tabler/icons-react'
import { useMutation } from '@tanstack/react-query'
import { MAX_ATTACHMENT_BYTES } from '@shared/constants'
import { ApiError } from '@shared/errors'
import { formatFileSize } from '@shared/files'
import type { FileUpload } from '@shared/schemas'
import { useApi } from '../../api/ApiProvider'
import { useAttachments, useDataMutation } from '../../api/queries'
import { confirmDelete } from '../../components/confirm'
import { QueryState } from '../../components/QueryState'
import layout from '../../styles/layout.module.css'
import classes from './Songs.module.css'

async function toUploads(files: File[]): Promise<FileUpload[]> {
  const tooBig = files.find((file) => file.size > MAX_ATTACHMENT_BYTES)
  if (tooBig) {
    throw new ApiError(
      'TOO_LARGE',
      `"${tooBig.name}" is too large (limit ${formatFileSize(MAX_ATTACHMENT_BYTES)}).`
    )
  }
  return Promise.all(
    files.map(async (file) => ({
      name: file.name,
      mimeType: file.type,
      data: new Uint8Array(await file.arrayBuffer())
    }))
  )
}

/** Files attached to a song (chord charts, sheet music, ...), stored inside the project file. */
export function AttachmentsSection({ songId }: { songId: string }) {
  const api = useApi()
  const attachments = useAttachments(songId)
  const add = useDataMutation(async (files: File[]) =>
    api.attachments.add(songId, await toUploads(files))
  )
  const remove = useDataMutation((attachmentId: string) => api.attachments.delete(attachmentId))
  const open = useMutation({
    mutationFn: (attachmentId: string) => api.files.openAttachment(attachmentId)
  })
  const saveAs = useMutation({
    mutationFn: (attachmentId: string) => api.files.saveAttachmentAs(attachmentId),
    onSuccess: (saved) => {
      if (saved) notifications.show({ color: 'green', message: 'File saved' })
    }
  })

  return (
    <section className={layout.card} aria-labelledby="files-title">
      <div className={layout.cardHeader}>
        <Title order={3} id="files-title" className={layout.cardTitle}>
          Files
        </Title>
        <FileButton multiple onChange={(files) => files.length > 0 && add.mutate(files)}>
          {(props) => (
            <Button
              {...props}
              size="xs"
              leftSection={<IconPaperclip size={16} />}
              loading={add.isPending}
            >
              Attach files
            </Button>
          )}
        </FileButton>
      </div>
      <QueryState query={attachments}>
        {(list) =>
          list.length === 0 ? (
            <Text className={layout.muted}>
              No files yet. Attach chord charts, sheet music or recordings; they are stored inside
              the project file.
            </Text>
          ) : (
            <ul className={classes.files}>
              {list.map((attachment) => (
                <li key={attachment.id} className={classes.file}>
                  <IconFile size={20} className={classes.fileIcon} aria-hidden />
                  <div className={classes.fileText}>
                    <Text className={classes.fileName}>{attachment.fileName}</Text>
                    <Text size="xs" className={layout.muted}>
                      {formatFileSize(attachment.sizeBytes)}
                    </Text>
                  </div>
                  <div className={layout.itemActions}>
                    <Tooltip label="Open">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Open ${attachment.fileName}`}
                        onClick={() => open.mutate(attachment.id)}
                      >
                        <IconExternalLink size={16} />
                      </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Save a copy…">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={`Save a copy of ${attachment.fileName}`}
                        onClick={() => saveAs.mutate(attachment.id)}
                      >
                        <IconDownload size={16} />
                      </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Delete">
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Delete ${attachment.fileName}`}
                        onClick={() =>
                          confirmDelete({
                            title: `Delete "${attachment.fileName}"?`,
                            message: 'The file will be removed from this project.',
                            onConfirm: () => remove.mutate(attachment.id)
                          })
                        }
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </section>
  )
}
