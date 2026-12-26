import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceAlarms, alarmAt, arm, finishAlarm, isAlarm, newAlarm } from '../src/alarmModel.ts'

const at = value => +new Date(value)
const minute = 60_000
const due = at('2026-05-04T08:00:00')
const sample = (days = []) => ({ ...newAlarm('اختبار', due), armedAt: due - minute, days })

test('a one-off rings once, survives reload and stays off after dismissal', () => {
  const items = [sample()]
  assert.equal(advanceAlarms(items, due - 1), items)
  const ring = advanceAlarms(items, due)
  assert.equal(ring[0].ringingAt, due)
  const restored = JSON.parse(JSON.stringify(ring))
  assert.ok(isAlarm(restored[0]))
  assert.equal(advanceAlarms(restored, due + minute), restored)
  const stopped = finishAlarm(restored[0], false, due + minute)
  assert.equal(stopped.enabled, false)
  assert.equal(alarmAt(arm(stopped, true, due + minute)), at('2026-05-05T08:00:00'))
})

test('snooze across midnight preserves the weekly schedule', () => {
  const night = at('2026-05-04T23:58:00')
  const [ring] = advanceAlarms([{ ...sample([1, 3]), time: '23:58' }], night)
  const snoozed = finishAlarm(ring, true, night)
  assert.equal(alarmAt(snoozed), at('2026-05-05T00:03:00'))
  assert.ok(isAlarm(snoozed))
  const [again] = advanceAlarms([snoozed], night + 5 * minute)
  assert.equal(again.ringingAt, night + 5 * minute)
  assert.equal(alarmAt(finishAlarm(again, false, night + 6 * minute)), at('2026-05-06T23:58:00'))
})

test('resume catches the most recent occurrence without replaying older alarms', () => {
  const now = at('2026-05-18T08:23:00')
  const [old, weekly, off] = advanceAlarms([sample(), sample([1]), arm(sample(), false, due)], now)
  assert.equal(old.enabled, false)
  assert.equal(old.missedAt, due)
  assert.equal(weekly.ringingAt, now)
  assert.equal(off.ringingAt, undefined)
  const [timedOut] = advanceAlarms([weekly], now + 15 * minute)
  assert.ok(timedOut.missedAt)
  assert.equal(timedOut.ringingAt, undefined)
  assert.equal(alarmAt(timedOut), at('2026-05-25T08:00:00'))
})

test('a future start date excludes earlier weekdays at the same time', () => {
  const future = { ...sample([1]), date: '2026-05-11' }
  assert.equal(alarmAt(future), at('2026-05-11T08:00:00'))
  assert.equal(advanceAlarms([future], due)[0], future)
})

test('wall-clock time survives daylight saving changes', () => {
  const original = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    const before = at('2026-03-07T08:00:00')
    const daily = { ...newAlarm('اختبار', before), days: [0, 1, 2, 3, 4, 5, 6], armedAt: before }
    assert.equal(alarmAt(daily), before + 23 * 60 * minute)
    assert.equal(alarmAt(daily), at('2026-03-08T08:00:00'))
  } finally {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  }
})

test('import rejects invalid dates, sounds, volumes and repeat selections', () => {
  for (const patch of [{ date: '2026-02-29' }, { time: '24:00' }, { sound: 'missing' },
    { volume: 101 }, { days: [0, 0] }, { days: [7] }, { armedAt: NaN }]) {
    assert.equal(isAlarm({ ...sample(), ...patch }), false)
  }
})
