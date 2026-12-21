import {
  Button,
  Chip,
  Modal,
  NumberInput,
  Radio,
  SegmentedControl,
  Select,
  Text,
  TextInput
} from '@mantine/core'
import { DatePickerInput, TimeInput } from '@mantine/dates'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  formatDisplayDate,
  localToday,
  maxDate,
  weekdayOf,
  WEEKDAY_SHORT_NAMES,
  WEEKDAYS,
  type Weekday
} from '@shared/dates'
import {
  describeMonthlyDay,
  describeSchedule,
  monthPosition,
  upcomingOccurrences,
  type MonthlyBy
} from '@shared/recurrence'
import type { EventInput, Recurrence } from '@shared/schemas'
import type { BandEvent, ScheduleChange } from '@shared/types'
import { useApi } from '../../api/ApiProvider'
import { keys } from '../../api/queries'
import { plural } from '../../lib/format'
import layout from '../../styles/layout.module.css'
import classes from './EventFormModal.module.css'

type Repeat = 'none' | Recurrence['freq']

interface FormValues {
  name: string
  startDate: string | null
  startTime: string
  repeat: Repeat
  interval: number | string
  weekdays: Weekday[]
  monthlyBy: MonthlyBy
  ends: 'never' | 'onDate'
  until: string | null
}

const UNIT: Record<Recurrence['freq'], [string, string]> = {
  daily: ['day', 'days'],
  weekly: ['week', 'weeks'],
  monthly: ['month', 'months']
}

function initialValues(event?: BandEvent): FormValues {
  if (!event) {
    const today = localToday()
    return {
      name: '',
      startDate: today,
      startTime: '',
      repeat: 'weekly',
      interval: 1,
      weekdays: [weekdayOf(today)],
      monthlyBy: 'dayOfMonth',
      ends: 'never',
      until: null
    }
  }
  const recurrence = event.recurrence
  return {
    name: event.name,
    startDate: event.startDate,
    startTime: event.startTime ?? '',
    repeat: recurrence?.freq ?? 'none',
    interval: recurrence?.interval ?? 1,
    weekdays: recurrence?.weekdays ?? [weekdayOf(event.startDate)],
    monthlyBy: recurrence?.monthlyBy ?? 'dayOfMonth',
    ends: recurrence?.until ? 'onDate' : 'never',
    until: recurrence?.until ?? null
  }
}

/** The monthly choices that make sense for the start date. */
function monthlyOptions(startDate: string): MonthlyBy[] {
  return monthPosition(startDate).isLast
    ? ['dayOfMonth', 'nthWeekday', 'lastWeekday']
    : ['dayOfMonth', 'nthWeekday']
}

function toEventInput(values: FormValues): EventInput | null {
  const startDate = values.startDate
  if (!startDate || values.name.trim() === '') return null
  const interval = Math.max(1, Math.floor(Number(values.interval) || 1))
  let recurrence: Recurrence | null = null
  if (values.repeat !== 'none') {
    recurrence = {
      freq: values.repeat,
      interval,
      until: values.ends === 'onDate' ? values.until : null
    }
    if (values.repeat === 'weekly') {
      recurrence.weekdays = values.weekdays.length > 0 ? values.weekdays : [weekdayOf(startDate)]
    }
    if (values.repeat === 'monthly') {
      recurrence.monthlyBy = monthlyOptions(startDate).includes(values.monthlyBy)
        ? values.monthlyBy
        : 'dayOfMonth'
    }
  }
  return { name: values.name.trim(), startDate, startTime: values.startTime || null, recurrence }
}

function describeChange(change: ScheduleChange): string | null {
  const parts = [
    change.removed > 0 && `${plural(change.removed, 'empty date')} removed`,
    change.detached > 0 &&
      `${plural(change.detached, 'planned date')} kept (marked as off schedule)`,
    change.reattached > 0 && `${plural(change.reattached, 'date')} back on the schedule`
  ].filter(Boolean)
  return parts.length > 0 ? `${parts.join(', ')}.` : null
}

interface EventFormModalProps {
  /** The event to edit; omit to create a new one. */
  event?: BandEvent
  onClose: () => void
  onCreated?: (event: BandEvent) => void
}

export function EventFormModal({ event, onClose, onCreated }: EventFormModalProps) {
  const api = useApi()
  const queryClient = useQueryClient()
  const form = useForm<FormValues>({
    mode: 'controlled',
    initialValues: initialValues(event),
    validate: {
      name: (value) => (value.trim() ? null : 'Give the event a name'),
      startDate: (value) => (value ? null : 'Choose a date'),
      interval: (value, values) =>
        values.repeat === 'none' || (Number(value) >= 1 && Number(value) <= 99)
          ? null
          : 'Enter a number from 1 to 99',
      until: (value, values) => {
        if (values.repeat === 'none' || values.ends !== 'onDate') return null
        if (!value) return 'Choose the last date'
        return values.startDate && value < values.startDate
          ? 'Must be on or after the start date'
          : null
      }
    }
  })

  const save = useMutation({
    mutationFn: async (input: EventInput) => {
      if (event) return api.events.update(event.id, input, { today: localToday() })
      return { event: await api.events.create(input), change: null }
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: keys.data })
      const summary = result.change && describeChange(result.change)
      if (summary) notifications.show({ title: 'Schedule updated', message: summary })
      if (!event) onCreated?.(result.event)
      onClose()
    }
  })

  const values = form.values
  const input = toEventInput(values)
  const startDate = values.startDate
  const preview =
    input && (values.ends !== 'onDate' || values.until)
      ? upcomingOccurrences(input, maxDate(localToday(), input.startDate), 5)
      : []
  const [unitSingular, unitPlural] = values.repeat === 'none' ? ['', ''] : UNIT[values.repeat]

  return (
    <Modal opened onClose={onClose} title={event ? 'Edit event' : 'New event'} size="lg">
      <form
        className={layout.stack}
        onSubmit={form.onSubmit((submitted) => {
          const eventInput = toEventInput(submitted)
          if (eventInput) save.mutate(eventInput)
        })}
      >
        <TextInput
          label="Name"
          placeholder="Sunday Service"
          data-autofocus
          {...form.getInputProps('name')}
        />

        <div className={classes.twoColumns}>
          <DatePickerInput
            label={values.repeat === 'none' ? 'Date' : 'Starts on'}
            valueFormat="ddd D MMM YYYY"
            {...form.getInputProps('startDate')}
          />
          <TimeInput
            label="Start time"
            description="Optional"
            {...form.getInputProps('startTime')}
          />
        </div>

        <Select
          label="Repeats"
          allowDeselect={false}
          data={[
            { value: 'none', label: 'Does not repeat (one-off)' },
            { value: 'daily', label: 'Daily' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' }
          ]}
          {...form.getInputProps('repeat')}
        />

        {values.repeat !== 'none' && (
          <div className={classes.repeatBox}>
            <div className={classes.inlineRow}>
              <Text size="sm">Every</Text>
              <NumberInput
                aria-label={`Number of ${unitPlural}`}
                min={1}
                max={99}
                allowDecimal={false}
                className={classes.intervalInput}
                {...form.getInputProps('interval')}
              />
              <Text size="sm">{Number(values.interval) === 1 ? unitSingular : unitPlural}</Text>
            </div>

            {values.repeat === 'weekly' && (
              <div className={layout.tightStack}>
                <Text size="sm">On</Text>
                <Chip.Group
                  multiple
                  value={values.weekdays}
                  onChange={(days) => form.setFieldValue('weekdays', days as Weekday[])}
                >
                  <div className={classes.weekdays}>
                    {WEEKDAYS.map((day) => (
                      <Chip key={day} value={day} size="sm">
                        {WEEKDAY_SHORT_NAMES[day]}
                      </Chip>
                    ))}
                  </div>
                </Chip.Group>
              </div>
            )}

            {values.repeat === 'monthly' && startDate && (
              <Radio.Group
                label="On"
                value={
                  monthlyOptions(startDate).includes(values.monthlyBy)
                    ? values.monthlyBy
                    : 'dayOfMonth'
                }
                onChange={(value) => form.setFieldValue('monthlyBy', value as MonthlyBy)}
              >
                <div className={layout.tightStack}>
                  {monthlyOptions(startDate).map((option) => (
                    <Radio
                      key={option}
                      value={option}
                      label={describeMonthlyDay(startDate, option)}
                    />
                  ))}
                </div>
              </Radio.Group>
            )}

            <div className={layout.tightStack}>
              <Text size="sm">Ends</Text>
              <div className={classes.inlineRow}>
                <SegmentedControl
                  data={[
                    { value: 'never', label: 'Never' },
                    { value: 'onDate', label: 'On a date' }
                  ]}
                  {...form.getInputProps('ends')}
                />
                {values.ends === 'onDate' && (
                  <DatePickerInput
                    aria-label="Last date"
                    placeholder="Last date"
                    valueFormat="ddd D MMM YYYY"
                    minDate={startDate ?? undefined}
                    className={classes.untilInput}
                    {...form.getInputProps('until')}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {input && (
          <div className={classes.preview} aria-live="polite">
            <Text className={classes.previewSchedule}>
              {describeSchedule(input)}
              {input.startTime ? ` · ${input.startTime}` : ''}
            </Text>
            <Text size="sm" className={layout.muted}>
              {preview.length > 0
                ? `Next: ${preview.map(formatDisplayDate).join(', ')}`
                : 'No upcoming dates.'}
            </Text>
          </div>
        )}

        {event && (
          <Text size="sm" className={layout.muted}>
            Changing the schedule never alters past dates. Future dates that no longer fit are
            removed, unless they already have a lineup, songs or notes.
          </Text>
        )}

        <div className={layout.formActions}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {event ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
