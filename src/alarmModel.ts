import { t } from './i18n.ts'

export const melodies = {
  dawn: t('ضوء الفجر', 'First light'),
  drops: t('قطرات الندى', 'Dewdrops'),
  keys: t('بيانو هادئ', 'Soft piano'),
}

export type Melody = keyof typeof melodies

export type Alarm = {
  id: string
  noteId?: string
  title: string
  date: string
  time: string
  days: number[]
  enabled: boolean
  sound: Melody
  volume: number
  gradual: boolean
  snooze: number
  armedAt: number
  snoozedUntil?: number
  ringingAt?: number
  missedAt?: number
}

const minute = 60_000
const catchUp = 60 * minute
const maxRing = 15 * minute
const two = (n: number) => String(n).padStart(2, '0')

export function localDate(date: Date) {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

function validTimestamp(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < 253402300800000
}

export function isAlarm(value: unknown): value is Alarm {
  if (!value || typeof value !== 'object') return false
  const a = value as Alarm
  if (typeof a.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(a.date)) return false
  const day = new Date(a.date)
  return validTimestamp(day.getTime()) && day.toISOString().slice(0, 10) === a.date &&
    typeof a.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) &&
    typeof a.id === 'string' && a.id.length > 0 && typeof a.title === 'string' &&
    (a.noteId === undefined || (typeof a.noteId === 'string' && /^[\w-]*$/.test(a.noteId))) &&
    Array.isArray(a.days) && a.days.length <= 7 && new Set(a.days).size === a.days.length &&
    a.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6) &&
    typeof a.enabled === 'boolean' && typeof a.gradual === 'boolean' &&
    typeof a.sound === 'string' && Object.hasOwn(melodies, a.sound) &&
    Number.isInteger(a.volume) && a.volume > 0 && a.volume <= 100 &&
    Number.isInteger(a.snooze) && a.snooze >= 0 && a.snooze <= 60 &&
    validTimestamp(a.armedAt) &&
    [a.snoozedUntil, a.ringingAt, a.missedAt].every(t => t === undefined || validTimestamp(t)) &&
    !(a.snoozedUntil && a.ringingAt) && (a.enabled || (!a.snoozedUntil && !a.ringingAt))
}

export function newAlarm(title = '', time = Date.now() + 5 * minute): Alarm {
  const when = new Date(Math.ceil(time / minute) * minute)
  return {
    id: crypto.randomUUID(),
    title: title.slice(0, 100),
    date: localDate(when),
    time: `${two(when.getHours())}:${two(when.getMinutes())}`,
    days: [],
    enabled: true,
    sound: 'dawn',
    volume: 70,
    gradual: true,
    snooze: 5,
    armedAt: Date.now(),
  }
}

// Calendar arithmetic preserves local wall time when days have 23 or 25 hours.
function weekdayTime(a: Alarm, from: number, direction: 1 | -1) {
  const start = new Date(from)
  const [h, m] = a.time.split(':').map(Number)
  for (let i = 0; i <= 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i * direction, h, m)
    if (a.days.includes(d.getDay()) && (direction === 1 ? +d > from : +d <= from)) return +d
  }
  return Infinity
}

export function alarmAt(a: Alarm): number {
  if (a.ringingAt) return a.ringingAt
  if (a.snoozedUntil) return a.snoozedUntil
  if (!a.days.length) return +new Date(`${a.date}T${a.time}:00`)
  const first = +new Date(`${a.date}T00:00:00`)
  return weekdayTime(a, Math.max(first - 1, a.armedAt), 1)
}

export function nearestDate(time: string, now: number) {
  const today = new Date(now)
  if (+new Date(`${localDate(today)}T${time}:00`) <= now) today.setDate(today.getDate() + 1)
  return localDate(today)
}

export function arm(a: Alarm, enabled: boolean, now: number): Alarm {
  const reset = {
    ...a, enabled, armedAt: now,
    snoozedUntil: undefined, ringingAt: undefined, missedAt: undefined,
  }
  if (enabled && !reset.days.length && alarmAt(reset) <= now) {
    reset.date = nearestDate(reset.time, now)
  }
  return reset
}

export function finishAlarm(a: Alarm, snooze: boolean, now: number): Alarm {
  if (snooze && a.snooze > 0) {
    return { ...arm(a, true, now), date: a.date, snoozedUntil: now + a.snooze * minute }
  }
  return arm(a, !!a.days.length, now)
}

// Persist the ringing/snoozed state along with the alarm. Reloading a window or
// waking the PC can then neither lose a recent alarm nor replay days of old ones.
export function advanceAlarms(alarms: Alarm[], now: number): Alarm[] {
  let changed = false
  const updated = alarms.map(a => {
    if (!a.enabled) return a
    const at = alarmAt(a)
    if (at > now || (a.ringingAt && now - at < maxRing)) return a
    changed = true
    let last = at
    if (a.days.length && now - at >= catchUp) {
      last = Math.max(at, weekdayTime(a, now, -1))
    }
    if (now - last <= catchUp && (!a.ringingAt || last > a.ringingAt)) {
      return { ...a, ringingAt: now, snoozedUntil: undefined, missedAt: undefined }
    }
    return { ...finishAlarm(a, false, now), missedAt: last }
  })
  return changed ? updated : alarms
}
