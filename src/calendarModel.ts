import { t } from './i18n.ts'

export type CalendarView = 'month' | 'week' | 'day' | 'agenda'
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
export type CalendarGroup = { id: string; name: string; color: string; visible: boolean }

/** Dates and times are wall clock values in the user's local time zone. */
export type CalendarEvent = {
  id: string
  calendarId: string
  title: string
  day: string
  endDay: string
  allDay: boolean
  start: string
  end: string
  repeat: Repeat
  until: string
  color: string
  noteId: string
  description: string
}

export type CalendarData = {
  events: CalendarEvent[]
  calendars: CalendarGroup[]
  view: CalendarView
  weekStart: number
  days: number[]
  clock: '12' | '24'
  compact: boolean
  showTimes: boolean
  accent: string
}

const defaultNames = {
  personal: ['شخصي', 'Personal'],
  work: ['العمل', 'Work'],
  study: ['الدراسة', 'Study'],
} as const

// Localize untouched built-in labels in existing workspaces without rewriting them.
export function calendarName(group: CalendarGroup) {
  const names = Object.hasOwn(defaultNames, group.id) ? defaultNames[group.id as keyof typeof defaultNames] : undefined
  return names && (group.name === names[0] || group.name === names[1]) ? t(names[0], names[1]) : group.name
}

export const defaultCalendar: CalendarData = {
  events: [],
  calendars: [
    { id: 'personal', name: t(...defaultNames.personal), color: '#6457db', visible: true },
    { id: 'work', name: t(...defaultNames.work), color: '#178676', visible: true },
    { id: 'study', name: t(...defaultNames.study), color: '#d07b28', visible: true },
  ],
  view: 'month',
  weekStart: 6,
  days: [6, 0, 1, 2, 3, 4, 5],
  clock: '12',
  compact: false,
  showTimes: true,
  accent: '#6155e9',
}

export const two = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) =>
  [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-')

export function asDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

export function shiftDay(day: Date, delta: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + delta, 12)
}

export function shiftMonth(day: Date, delta: number) {
  const month = day.getMonth() + delta
  const last = new Date(day.getFullYear(), month + 1, 0).getDate()
  return new Date(day.getFullYear(), month, Math.min(day.getDate(), last), 12)
}

export function startOfWeek(date: Date, start: number) {
  return shiftDay(date, -((date.getDay() - start + 7) % 7))
}

export function minutes(time: string) {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function timeKey(m: number) {
  return two(Math.floor(m / 60)) + ':' + two(m % 60)
}

export function clockText(time: string, clock: CalendarData['clock']) {
  if (clock === '24') return time
  const hour = Number(time.slice(0, 2))
  return (hour % 12 || 12) + time.slice(2) + (hour < 12 ? t(' ص', ' AM') : t(' م', ' PM'))
}

/** Multi-day spans are inclusive and all-day. Repeating events have one day per occurrence. */
export function occurs(event: CalendarEvent, date: Date) {
  const key = dayKey(date)
  if (key < event.day || (event.until && key > event.until)) return false
  switch (event.repeat) {
    case 'none': return key <= event.endDay
    case 'daily': return true
    case 'weekly': return date.getDay() === asDate(event.day).getDay()
    case 'monthly': return key.slice(8) === event.day.slice(8)
    case 'yearly': return key.slice(5) === event.day.slice(5)
  }
}

/** The alarm is a one-time reminder. Skip past instances even when editing a series. */
export function nextReminder(event: CalendarEvent, now: Date): number | null {
  const start = event.allDay ? '09:00' : event.start
  const [hour, minute] = start.split(':').map(Number)
  let date = asDate(event.day < dayKey(now) ? dayKey(now) : event.day)
  // A Feb 29 occurrence can be eight years away across a non-leap century.
  for (let step = 0; step <= 366 * 8; step++, date = shiftDay(date, 1)) {
    const key = dayKey(date)
    if ((event.repeat === 'none' && key > event.endDay) || (event.until && key > event.until)) break
    if (!occurs(event, date)) continue
    const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute)
    if (at > now) return at.getTime()
  }
  return null
}

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
export const isDay = (v: unknown): v is string => typeof v === 'string' &&
  /^[1-9]\d{3}-\d{2}-\d{2}$/.test(v) && dayKey(asDate(v)) === v
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

export type TimeSlot = Pick<CalendarEvent, 'start' | 'end'>

// Only the selected date is checked. Hidden calendars stay private, and
// all-day entries such as holidays do not occupy every minute of the day.
export function timingConflict(
  calendar: Pick<CalendarData, 'events' | 'calendars'>,
  draft: TimeSlot & Pick<CalendarEvent, 'id' | 'day' | 'allDay'>,
  now: Date,
) {
  if (draft.allDay || !isDay(draft.day) || !isTime(draft.start) || !isTime(draft.end) ||
      draft.start >= draft.end) return
  const day = asDate(draft.day)
  const visible = new Set(calendar.calendars.filter(group => group.visible).map(group => group.id))
  const busy = calendar.events.filter(e => e.id !== draft.id && !e.allDay &&
    visible.has(e.calendarId) && occurs(e, day)).sort((a, b) => a.start.localeCompare(b.start))
  const clashes = busy.filter(e => e.start < draft.end && draft.start < e.end)
  if (!clashes.length) return
  const alternatives: TimeSlot[] = []
  const today = dayKey(now)
  if (draft.day < today) return { clashes, alternatives }

  const start = minutes(draft.start)
  const length = minutes(draft.end) - start
  let free = draft.day === today ? now.getHours() * 60 + now.getMinutes() + 1 : 0
  let before: TimeSlot | undefined
  let after: TimeSlot | undefined
  // Intersect the gaps between merged busy intervals with the remaining
  // part of the local day. A slot may end exactly when a meeting starts.
  function gap(until: number) {
    if (until - free < length) return
    // A clash may begin part-way through the requested slot. Classify
    // the free interval by its beginning, even when it spans draft.start.
    const earlier = free <= start
    const from = earlier ? until - length : free
    const slot = { start: timeKey(from), end: timeKey(from + length) }
    const a = new Date(draft.day + 'T' + slot.start + ':00')
    const b = new Date(draft.day + 'T' + slot.end + ':00')
    // Avoid proposing an unavailable or clock-changing DST interval.
    if (+a <= +now || +b - +a !== length * 60000 || a.getHours() !== Math.floor(from / 60)) return
    if (earlier) before = slot
    else if (!after) after = slot
  }
  for (const entry of busy) {
    gap(minutes(entry.start))
    free = Math.max(free, minutes(entry.end))
    if (after) break
  }
  if (!after) gap(1439)
  if (after) alternatives.push(after)
  if (before) alternatives.push(before)
  return { clashes, alternatives }
}

const color = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const weekday = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 7
const label = (v: unknown): v is string => typeof v === 'string' && !!v.trim()

export function isCalendar(value: unknown): value is CalendarData {
  if (!record(value) || !Array.isArray(value.calendars) || !value.calendars.length ||
      !Array.isArray(value.events) || !Array.isArray(value.days) ||
      !value.days.length || !value.days.every(weekday) || !weekday(value.weekStart) ||
      new Set(value.days).size !== value.days.length ||
      !['month', 'week', 'day', 'agenda'].includes(value.view as string) ||
      !['12', '24'].includes(value.clock as string) || !color(value.accent) ||
      typeof value.compact !== 'boolean' || typeof value.showTimes !== 'boolean') return false
  const groups = new Set<string>()
  for (const c of value.calendars) {
    if (!record(c) || !label(c.id) || groups.has(c.id) || !label(c.name) ||
        !color(c.color) || typeof c.visible !== 'boolean') return false
    groups.add(c.id)
  }
  const ids = new Set<string>()
  for (const e of value.events) {
    if (!record(e) || !label(e.id) || ids.has(e.id) || !label(e.title) || !label(e.calendarId) ||
        !groups.has(e.calendarId) || !isDay(e.day) || !isDay(e.endDay) || e.day > e.endDay ||
        typeof e.allDay !== 'boolean' || !isTime(e.start) || !isTime(e.end) ||
        (!e.allDay && (e.day !== e.endDay || e.start >= e.end)) ||
        !['none', 'daily', 'weekly', 'monthly', 'yearly'].includes(e.repeat as string) ||
        (e.repeat !== 'none' && e.day !== e.endDay) ||
        (e.until !== '' && (e.repeat === 'none' || !isDay(e.until) || e.until < e.day)) ||
        (e.color !== '' && !color(e.color)) || typeof e.description !== 'string' ||
        typeof e.noteId !== 'string') return false
    ids.add(e.id)
  }
  return true
}
