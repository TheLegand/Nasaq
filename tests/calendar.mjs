import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  asDate, clockText, dayKey, defaultCalendar, isCalendar, minutes, nextReminder,
  occurs, shiftDay, shiftMonth, startOfWeek, timeKey, timingConflict,
} from '../src/calendarModel.ts'

const event = {
  id: '1', calendarId: 'personal', title: 'الاجتماع', color: '', description: '',
  day: '2026-12-26', endDay: '2026-12-26', start: '12:30', end: '13:00',
  allDay: false, repeat: 'none', until: '', noteId: 'note-one',
}
const validEvent = (overrides) => isCalendar({ ...defaultCalendar, events: [{ ...event, ...overrides }] })

const occupied = (id, start, end, overrides = {}) => ({ ...event, id, start, end, ...overrides })
function conflict(events, patch = {}, now = new Date(2026, 11, 25, 10)) {
  return timingConflict({ ...defaultCalendar, events }, { ...event, ...patch }, now)
}

test('editing excludes self, touching endpoints, all-day entries, hidden calendars and other days', () => {
  const events = [
    event, occupied('before', '12:00', '12:30'), occupied('after', '13:00', '13:50'),
    { ...event, id: 'holiday', allDay: true }, { ...event, id: 'gone', calendarId: 'hidden' },
    { ...event, id: 'elsewhere', day: '2026-12-27', endDay: '2026-12-27' },
  ]
  const calendars = [...defaultCalendar.calendars, { id: 'hidden', visible: false, name: 'خاص', color: '#112233' }]
  assert.equal(timingConflict({ events, calendars }, event, new Date(2026, 0)), undefined)
  for (const bad of [{ day: '' }, { start: '' }, { start: '15:31' }, { end: '24:80' }, { allDay: true }]) {
    assert.equal(conflict([{ ...event, id: 'busy' }], bad), undefined)
  }
})

test('the closest free slots account for nested meetings, consecutive events and exact duration', () => {
  const events = [
    occupied('inside', '12:43', '12:51'), occupied('late', '13:01', '13:15'),
    occupied('long', '12:08', '13:01'), occupied('next', '13:40', '14:07'),
    occupied('early', '11:00', '11:38'),
  ]
  const result = conflict(events)
  assert.deepEqual(result.clashes.map(e => e.id), ['long', 'inside'])
  assert.deepEqual(result.alternatives, [
    { start: '14:07', end: '14:37' }, { start: '11:38', end: '12:08' },
  ])
  assert.deepEqual(events.map(e => e.id), ['inside', 'late', 'long', 'next', 'early'])
})

test('recurring commitments only block actual occurrences and respect inclusive end dates', () => {
  const weekly = { ...event, id: 'repeat', day: '2026-12-19', endDay: '2026-12-19', repeat: 'weekly', until: event.day }
  assert.deepEqual(conflict([weekly]).clashes,[weekly])
  assert.equal(conflict([weekly], { day: '2027-01-02' }), undefined)
  assert.equal(conflict([weekly], { day: '2026-12-25' }), undefined)
  assert.equal(conflict([{ ...weekly, repeat: 'monthly' }]), undefined)
})

test('a past day, a full day and the final minutes never produce stale or next-day proposals', () => {
  const events = [occupied('meeting', '12:16', '15:40')]
  assert.deepEqual(conflict(events, {}, new Date(2026, 11, 27)).alternatives, [])
  assert.deepEqual(conflict(events, {}, new Date(2026, 11, 26, 12, 55)).alternatives, [{ start:'15:40', end:'16:10' }])
  assert.deepEqual(conflict([occupied('busy', '00:00', '23:59')]).alternatives, [])
  assert.deepEqual(conflict([occupied('late', '23:20', '23:36')], { start:'23:14', end:'23:40' }).alternatives,
    [{ start:'22:54', end:'23:20' }])
})

test('suggestions match exhaustive minute-by-minute search across 200 different schedules', () => {
  let state = 4721
  const integer = maximum => {
    state = (1664525 * state + 1013904223) >>> 0
    return Math.floor(state * maximum / 4294967296)
  }
  for (let n = 0; n < 200; n++) {
    const duration = 1 + integer(180)
    const start = integer(1440 - duration)
    const slot = min => ({ start: timeKey(min), end: timeKey(min + duration) })
    const ranges = [[start + integer(duration), start + duration]]
    for (let i = 0; i < n % 23; i++) {
      const from = integer(1439)
      ranges.push([from, Math.min(1439, from + 1 + integer(210))])
    }
    const events = ranges.map(([from, to], i) => occupied('busy-' + i, timeKey(from), timeKey(to)))
    const earliest = n % 2 ? 0 : 1 + integer(1439)
    const now = new Date(2026, 11, 26, 0, earliest - 1)
    const valid = m => ranges.every(([a, b]) => m >= b || m + duration <= a)
    const expected = []
    for (let m = Math.max(start, earliest); m + duration <= 1439; m++) {
      if (valid(m)) { expected.push(slot(m)); break }
    }
    for (let m = start; m >= earliest; m--) {
      if (valid(m)) { expected.push(slot(m)); break }
    }
    assert.deepEqual(conflict(events, slot(start), now).alternatives, expected, 'schedule ' + n)
  }
})

test('day and month navigation preserve local dates across year boundaries and leap years', () => {
  assert.equal(dayKey(shiftDay(asDate('2026-12-31'), 1)), '2027-01-01')
  assert.equal(dayKey(shiftDay(asDate('2026-12-31'), -31)), '2026-11-30')
  assert.equal(dayKey(shiftMonth(asDate('2024-01-31'), 1)), '2024-02-29')
  assert.equal(dayKey(shiftMonth(asDate('2025-03-31'), -1)), '2025-02-28')
  assert.equal(dayKey(shiftMonth(asDate('2026-01-01'), -1)), '2025-12-01')
})

test('each week start selects the preceding or same weekday', () => {
  const saturday = asDate('2026-12-26')
  assert.equal(dayKey(startOfWeek(saturday, 6)), '2026-12-26')
  assert.equal(dayKey(startOfWeek(saturday, 0)), '2026-12-20')
  assert.equal(dayKey(startOfWeek(asDate('2027-01-01'), 1)), '2026-12-28')
})

test('12h formatting handles noon and midnight and 24h formatting preserves input', () => {
  assert.equal(clockText('00:05', '12'), '12:05 ص')
  assert.equal(clockText('12:00', '12'), '12:00 م')
  assert.equal(clockText('23:05', '12'), '11:05 م')
  assert.equal(clockText('05:00', '24'), '05:00')
  for (let i = 0; i < 1440; i++) assert.equal(minutes(timeKey(i)), i)
})

test('all-day spans and recurrence boundaries are inclusive', () => {
  const span = { ...event, allDay: true, endDay: '2027-01-03' }
  assert.equal(occurs(span, asDate('2026-12-25')), false)
  assert.equal(occurs(span, asDate('2026-12-26')), true)
  assert.equal(occurs(span, asDate('2027-01-03')), true)
  assert.equal(occurs(span, asDate('2027-01-04')), false)
  const weekly = { ...event, repeat: 'weekly', until: '2027-01-09' }
  assert.equal(occurs(weekly, asDate('2026-12-19')), false)
  assert.equal(occurs(weekly, asDate('2027-01-01')), false)
  assert.equal(occurs(weekly, asDate('2027-01-02')), true)
  assert.equal(occurs(weekly, asDate('2027-01-09')), true)
  assert.equal(occurs(weekly, asDate('2027-01-16')), false)
})

test('reminders skip past occurrences, respect final day, and start all-day events at 09:00', () => {
  const now = new Date(2026, 11, 26, 12, 30)
  assert.equal(nextReminder(event, now), null)
  assert.equal(nextReminder(event, new Date(+now - 1)), +now)
  assert.equal(nextReminder({ ...event, repeat: 'daily' }, now), +new Date(2026, 11, 27, 12, 30))
  assert.equal(nextReminder({ ...event, repeat: 'weekly' }, now), +new Date(2027, 0, 2, 12, 30))
  assert.equal(nextReminder({ ...event, repeat: 'weekly', until: '2027-01-01' }, now), null)
  assert.equal(nextReminder({ ...event, allDay: true, endDay: '2026-12-27' }, now), +new Date(2026, 11, 27, 9))
})

test('monthly and yearly dates skip nonexistent occurrences rather than drifting into the next month', () => {
  const monthly = { ...event, day: '2027-01-31', endDay: '2027-01-31', repeat: 'monthly' }
  assert.equal(nextReminder(monthly, new Date(2027, 1, 1)), +new Date(2027, 2, 31, 12, 30))
  const leap = { ...event, day: '2096-02-29', endDay: '2096-02-29', repeat: 'yearly' }
  assert.equal(nextReminder(leap, new Date(2096, 2, 1)), +new Date(2104, 1, 29, 12, 30))
})

test('calendar backup validator accepts custom groups and rejects corrupt settings', () => {
  assert.equal(isCalendar(defaultCalendar), true)
  assert.equal(isCalendar({ ...defaultCalendar, days: [5], weekStart: 4, clock: '24',
    calendars: [{ id: 'c', name: 'رحلات', color: '#00affF', visible: false }] }), true)
  for (const v of [null, [], { days: [] }, { days: [0, 0] }, { days: [1, 7] }, { weekStart: -1 },
    { calendars: [] }, { calendars: [...defaultCalendar.calendars, defaultCalendar.calendars[0]] },
    { calendars: [{}] }, { events: [event, event] }, { accent: 'red' }, { view: 'invalid' },
    { clock: 12 }, { showTimes: 1 }, { compact: null }]) {
    const candidate = v === null || Array.isArray(v) ? v : { ...defaultCalendar, ...v }
    assert.equal(isCalendar(candidate), false, JSON.stringify(v))
  }
})

test('event validation enforces valid dates, positive durations and supported recurrence spans', () => {
  assert.equal(validEvent({}), true)
  assert.equal(validEvent({ allDay: true, endDay: '2027-01-01' }), true)
  assert.equal(validEvent({ repeat: 'weekly', until: '2027-01-01' }), true)
  for (const v of [{ day: '2026-02-29' }, { day: '2026-00-01' }, { endDay: '2027-02-01' },
    { start: '12:90' }, { start: '13:00' }, { end: '24:00' }, { calendarId: 'missing' },
    { title: '  ' }, { noteId: 12 }, { description: null }, { color: 'purple' },
    { repeat: 'never' }, { repeat: 'monthly', until: '2026-12-20' },
    { allDay: true, endDay: '2027-01-01', repeat: 'daily' }]) {
    assert.equal(validEvent(v), false, JSON.stringify(v))
  }
})
