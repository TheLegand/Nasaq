import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  asDate, clockText, dayKey, defaultCalendar, isCalendar, minutes, nextReminder,
  occurs, shiftDay, shiftMonth, startOfWeek, timeKey,
} from '../src/calendarModel.ts'

const event = {
  id: '1', calendarId: 'personal', title: 'الاجتماع', color: '', description: '',
  day: '2026-12-26', endDay: '2026-12-26', start: '12:30', end: '13:00',
  allDay: false, repeat: 'none', until: '', noteId: 'note-one',
}
const validEvent = (overrides) => isCalendar({ ...defaultCalendar, events: [{ ...event, ...overrides }] })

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
