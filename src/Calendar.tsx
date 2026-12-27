import { dir, english, locale, t } from './i18n.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import {
  AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Eye, EyeOff,
  CalendarClock, Link2, Palette, Plus, Repeat2, SlidersHorizontal, Trash2, Undo2, X,
} from 'lucide-react'
import {
  asDate, calendarName, clockText, dayKey, defaultCalendar, minutes, nextReminder, occurs,
  shiftDay, shiftMonth, startOfWeek, timeKey, timingConflict,
} from './calendarModel'
import type { CalendarData, CalendarEvent, CalendarView, Repeat, TimeSlot } from './calendarModel'
import './calendar.css'

type Props = {
  value: CalendarData
  onChange: (data: CalendarData) => void
  notes: { id: string; title: string }[]
  openNote: (id: string) => void
  addAlarm: (title: string, time: number, noteId?: string) => void
}
type Item = CalendarEvent & { tint: string; group: string }
type Day = { date: Date; key: string; items: Item[] }
type Actions = {
  value: CalendarData
  today: string
  select: (d: Date) => void
  create: (d: Date, hour?: number) => void
  edit: (item: Item) => void
}

const dayOfWeek = new Intl.DateTimeFormat(locale, { weekday: 'long' })
const shortWeekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const week = Array.from({ length: 7 }, (_, i) => dayOfWeek.format(new Date(2023, 0, 1 + i)))
const dayLabels = week.map((name, i) => english ? shortWeekday.format(new Date(2023, 0, 1 + i)) : name)
const views: Record<CalendarView, string> = { month: t('شهر', 'Month'), week: t('أسبوع', 'Week'), day: t('يوم', 'Day'), agenda: t('قائمة', 'Agenda') }
const repeatLabels: Record<Repeat, string> = {
  none: t('بدون تكرار', 'Does not repeat'), daily: t('يوميًا', 'Daily'), weekly: t('أسبوعيًا', 'Weekly'), monthly: t('شهريًا', 'Monthly'), yearly: t('سنويًا', 'Yearly'),
}
const colors = ['#6155e9', '#3579c8', '#178676', '#d07b28', '#d05773', '#9860bd']
const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
const rangeDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
const longDate = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'long' })
const shortDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
const tint = (color: string) => ({ '--nc-tint': color }) as CSSProperties
const order = (first: number) => Array.from({ length: 7 }, (_, i) => (first + i) % 7)

function isLight(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4
  })
  return .2126 * r + .7152 * g + .0722 * b > .18
}

export function makeEvent(d: Date, data: CalendarData, hour?: number): CalendarEvent {
  const now = new Date()
  const start = hour ?? (dayKey(d) === dayKey(now) ? Math.min(now.getHours() + 1, 23) : 9)
  return {
    id: crypto.randomUUID(), title: '', calendarId: (data.calendars.find(c => c.visible) ?? data.calendars[0]).id,
    day: dayKey(d), endDay: dayKey(d), allDay: false, start: timeKey(start * 60),
    end: timeKey(Math.min(start * 60 + 60, 1439)), repeat: 'none', until: '',
    description: '', noteId: '', color: '',
  }
}

export default function Calendar(props: Props) {
  const { value, onChange } = props
  const { view, days, weekStart, events, calendars } = value
  const [date, setDate] = useState(() => new Date())
  const [now, setNow] = useState(() => new Date())
  const [draft, setDraft] = useState<CalendarEvent | null>(null)
  const [settings, setSettings] = useState(false)
  const today = dayKey(now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const start = startOfWeek(date, weekStart)
  const end = shiftDay(start, 6)
  const title = view === 'day' ? fullDate.format(date) :
    view === 'week' ? rangeDate.formatRange(start, end) :
    monthYear.format(date)
  const weekdays = order(weekStart).filter(i => days.includes(i))
  const list = useMemo(() => {
    const groups = new Map(calendars.filter(c => c.visible).map(c => [c.id, c]))
    const filtered: Item[] = []
    for (const event of events) {
      const group = groups.get(event.calendarId)
      if (group) filtered.push({ ...event, tint: event.color || group.color, group: calendarName(group) })
    }
    return filtered.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start))
  }, [events, calendars])

  const schedule = useMemo(() => {
    const first = new Date(date.getFullYear(), date.getMonth(), 1, 12)
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0, 12)
    const from = view === 'day' ? date : view === 'week' ? startOfWeek(date, weekStart) :
      view === 'month' ? startOfWeek(first, weekStart) : first
    const to = view === 'day' ? date : view === 'week' ? shiftDay(from, 6) :
      view === 'month' ? shiftDay(startOfWeek(last, weekStart), 6) : last
    const result: Day[] = []
    for (let d = from; d <= to; d = shiftDay(d, 1)) {
      if ((view === 'month' || view === 'week') && !days.includes(d.getDay())) continue
      result.push({ date: d, key: dayKey(d), items: list.filter(e => occurs(e, d)) })
    }
    return result
  }, [date, days, list, view, weekStart])

  function change(delta: number) {
    const next = view === 'day' ? shiftDay(date, delta) : view === 'week' ? shiftDay(date, delta * 7) : shiftMonth(date, delta)
    if (next.getFullYear() >= 1000 && next.getFullYear() <= 9999) setDate(next)
  }

  const actions: Actions = {
    today, value,
    edit: item => setDraft(events.find(e => e.id === item.id)!),
    create: (d, hour) => setDraft(makeEvent(d, value, hour)),
    select: d => { setDate(d); onChange({ ...value, view: 'day' }) },
  }

  function filter(id: string) {
    onChange({ ...value, calendars: calendars.map(c => c.id === id ? { ...c, visible: !c.visible } : c) })
  }
  const visible = calendars.some(c => c.visible)
  const columns = view === 'day' ? 1 : weekdays.length
  return <section className={'nc' + (value.compact ? ' nc-compact' : '') + (isLight(value.accent) ? ' nc-light' : '')} dir={dir}
    style={{ '--nc-accent': value.accent, '--nc-cols': columns } as CSSProperties} aria-label={t('التقويم', 'Calendar')}>
    <div className="nc-tools">
      <div className="nc-row nc-navigate">
        <h2 aria-live="polite">
          <label className="nc-jump" title={t('الانتقال إلى تاريخ', 'Go to date')}>
            {title}
            <input aria-label={t('الانتقال إلى تاريخ', 'Go to date')} type="date" min="1000-01-01" max="9999-12-31"
              value={dayKey(date)} onChange={e => {
                if (e.currentTarget.value && e.currentTarget.validity.valid) setDate(asDate(e.currentTarget.value))
              }}/>
          </label>
        </h2>
        <button className="nc-icon" title={t('السابق', 'Previous')} aria-label={t('السابق', 'Previous')} onClick={() => change(-1)}>{english ? <ChevronLeft/> : <ChevronRight/>}</button>
        <button className="nc-icon" title={t('التالي', 'Next')} aria-label={t('التالي', 'Next')} onClick={() => change(1)}>{english ? <ChevronRight/> : <ChevronLeft/>}</button>
        <button className="nc-button" onClick={() => setDate(new Date())}>{t('اليوم', 'Today')}</button>
      </div>
      <div className="nc-switcher" role="group" aria-label={t('طريقة العرض', 'Calendar view')}>
        {(Object.keys(views) as CalendarView[]).map(v => <button key={v} aria-pressed={v === view}
          onClick={() => onChange({ ...value, view: v })}>{views[v]}</button>)}
      </div>
      <div className="nc-row">
        <button className="nc-icon nc-config" title={t('تخصيص التقويم', 'Customize calendar')} aria-label={t('تخصيص التقويم', 'Customize calendar')} onClick={() => setSettings(true)}><SlidersHorizontal/></button>
        <button className="nc-button nc-primary" onClick={() => actions.create(date)}><Plus/>{t('موعد جديد', 'New event')}</button>
      </div>
    </div>
    <div className="nc-filters">
      {calendars.map(c => <button key={c.id} className="nc-filter" style={tint(c.color)}
        aria-pressed={c.visible} title={(c.visible ? t('إخفاء ', 'Hide ') : t('عرض ', 'Show ')) + calendarName(c)} onClick={() => filter(c.id)}>
        <i/>{calendarName(c)}
      </button>)}
      {!visible && <button className="nc-link" onClick={() => onChange({
        ...value, calendars: calendars.map(c => ({ ...c, visible: true })),
      })}>{t('إظهار الكل', 'Show all')}</button>}
    </div>
    {view === 'month' ? <Month actions={actions} schedule={schedule} weekdays={weekdays} date={date}/> :
      view === 'agenda' ? <Agenda actions={actions} schedule={schedule} date={date}/> :
        <TimeGrid actions={actions} schedule={schedule} now={now} selected={dayKey(date)}/>}
    {draft && <EventDialog {...props} event={draft} close={() => setDraft(null)} move={setDate}/>}
    {settings && <Settings value={value} onChange={onChange} close={() => setSettings(false)}/>}
  </section>
}

function DayButton({ d, actions }: { d: Day; actions: Actions }) {
  return <button className="nc-number" aria-current={d.key === actions.today ? 'date' : undefined}
    title={longDate.format(d.date)} aria-label={longDate.format(d.date)} onClick={() => actions.select(d.date)}>{d.date.getDate()}</button>
}

function EventChip({ item, actions }: { item: Item; actions: Actions }) {
  const time = item.allDay ? t('طوال اليوم', 'All day') : clockText(item.start, actions.value.clock)
  return <button className="nc-chip" style={tint(item.tint)} title={item.title + ' · ' + time}
    onClick={() => actions.edit(item)}>
    <bdi>{item.title}</bdi>
    {actions.value.showTimes && !item.allDay && <time>{time}</time>}
  </button>
}

function Month({ actions, schedule, weekdays, date }: {
  actions: Actions; schedule: Day[]; weekdays: number[]; date: Date
}) {
  const limit = actions.value.compact ? 3 : 2
  return <div className="nc-board nc-month-wrap">
    <div className="nc-month" style={{ gridTemplateRows: '38px repeat(' + schedule.length / weekdays.length + ', minmax(99px, 1fr))' }}>
      {weekdays.map(n => <div key={n} className="nc-weekday" title={week[n]}>{dayLabels[n]}</div>)}
      {schedule.map(d => <div key={d.key} className={'nc-cell' + (date.getMonth() !== d.date.getMonth() ? ' nc-outside' : '') +
        (d.key === actions.today ? ' nc-today' : '')}>
        <button className="nc-create" aria-label={t('موعد جديد في ', 'New event on ') + longDate.format(d.date)} onClick={() => actions.create(d.date)}><Plus/></button>
        <DayButton d={d} actions={actions}/>
        {d.items.slice(0, limit).map(e => <EventChip key={e.id} item={e} actions={actions}/>)}
        {d.items.length > limit && <button className="nc-more" onClick={() => actions.select(d.date)}>
          +{d.items.length - limit} {t('أخرى', 'more')}
        </button>}
      </div>)}
    </div>
  </div>
}

/** Divide simultaneous appointments into lanes, reclaiming full width between clusters. */
function arrange(items: Item[], hour: number) {
  const groups: { end: number; lanes: number[]; blocks: { item: Item; lane: number; top: number; height: number }[] }[] = []
  for (const item of items) {
    if (item.allDay) continue
    const top = minutes(item.start) / 60 * hour
    const height = Math.max(23, (minutes(item.end) - minutes(item.start)) / 60 * hour)
    let group = groups[groups.length - 1]
    if (!group || top >= group.end) {
      group = { end: 0, lanes: [], blocks: [] }
      groups.push(group)
    }
    const available = group.lanes.findIndex(end => end <= top)
    const lane = available < 0 ? group.lanes.length : available
    group.lanes[lane] = top + height
    group.end = Math.max(group.end, top + height)
    group.blocks.push({ item, lane, top, height })
  }
  return groups.flatMap(group => group.blocks.map(block => ({ ...block, width: 100 / group.lanes.length })))
}

function TimeGrid({ actions, schedule, now, selected }: { actions: Actions; schedule: Day[]; now: Date; selected: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const hour = actions.value.compact ? 46 : 64
  const hours = Array.from({ length: 24 }, (_, h) => h)
  const hasAllDay = schedule.some(d => d.items.some(e => e.allDay))
  const time = (v: string) => clockText(v, actions.value.clock)
  const selectedIndex = schedule.findIndex(d => d.key === selected)
  const first = schedule[selectedIndex]?.items.find(e => !e.allDay) ??
    schedule.flatMap(d => d.items).find(e => !e.allDay)
  const initialHour = first ? Math.max(0, Math.floor(minutes(first.start) / 60) - 1) : 7
  useEffect(() => {
    const container = scroller.current
    if (!container) return
    container.scrollTop = hour * initialHour
    if (selectedIndex >= 0) {
      const column = container.querySelectorAll<HTMLElement>('.nc-column-name')[selectedIndex]
      const offset = Math.max(0, 66 + (selectedIndex + .5) * column.offsetWidth - container.clientWidth / 2)
      container.scrollLeft = dir === 'ltr' ? offset : -offset
    }
  }, [hour, selected, initialHour, selectedIndex])
  return <div className="nc-board nc-scroll" ref={scroller}>
    <div className="nc-grid" style={{ '--nc-hour': hour + 'px' } as CSSProperties}>
      <div className="nc-grid-heading">
        <div className="nc-hour-title">{hasAllDay ? t('طوال اليوم', 'All day') : <Clock3/>}</div>
        {schedule.map(d => <div key={d.key} className="nc-column-name">
          <div>{dayLabels[d.date.getDay()]} <DayButton d={d} actions={actions}/></div>
          {d.items.filter(e => e.allDay).map(e => <EventChip key={e.id} item={e} actions={actions}/>)}
        </div>)}
      </div>
      <div className="nc-grid-body">
        <div>{hours.map(h => <div key={h} className="nc-hour">{time(timeKey(h * 60))}</div>)}</div>
        {schedule.map(d => <div key={d.key} className={'nc-day' + (d.key === actions.today ? ' nc-today' : '')}>
          {hours.map(h => <button key={h} className="nc-slot" onClick={() => actions.create(d.date, h)}
            aria-label={t('موعد جديد ', 'New event on ') + longDate.format(d.date) + ' ' + time(timeKey(h * 60))}/>)}
          {arrange(d.items, hour).map(({ item, top, height, width, lane }) => {
            const span = time(item.start) + ' – ' + time(item.end)
            return <button key={item.id} className="nc-block" onClick={() => actions.edit(item)}
              title={item.title + ' · ' + span} style={{ ...tint(item.tint), top, height: height - 1,
                width: 'calc(' + width + '% - 2px)', insetInlineStart: 'calc(' + width * lane + '% + 1px)' }}>
              <bdi>{item.title}</bdi>{height > 42 && <time>{span}</time>}
            </button>
          })}
          {d.key === actions.today &&
            <div className="nc-now" style={{ top: (now.getHours() + now.getMinutes() / 60) * hour }}/>}
        </div>)}
      </div>
    </div>
  </div>
}

function Agenda({ actions, schedule, date }: { actions: Actions; schedule: Day[]; date: Date }) {
  const days = schedule.filter(d => d.items.length)
  const time = (v: string) => clockText(v, actions.value.clock)
  return <div className="nc-board nc-agenda">
    {!days.length && <div className="nc-empty">
      <CalendarDays/><h3>{t('لا توجد مواعيد ظاهرة هذا الشهر', 'No visible events this month')}</h3>
      <button className="nc-button" onClick={() => actions.create(date)}><Plus/>{t('إضافة موعد', 'Add event')}</button>
    </div>}
    {days.map(d => <div key={d.key}>
      <div className="nc-date-line"><DayButton d={d} actions={actions}/>{week[d.date.getDay()]}</div>
      {d.items.map(item => <button key={item.id} className="nc-entry" style={tint(item.tint)} onClick={() => actions.edit(item)}>
        <time>{item.allDay ? t('طوال اليوم', 'All day') : time(item.start) + ' – ' + time(item.end)}</time>
        <bdi>{item.title}</bdi>{item.repeat !== 'none' && <Repeat2/>}{item.noteId && <Link2/>}
        <span>{item.group}</span>
      </button>)}
    </div>)}
  </div>
}

function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    node.querySelector<HTMLInputElement>('[data-first]')?.focus()
    return () => node.close()
  }, [])
  return <dialog ref={ref} className="nc-dialog" aria-label={title} onCancel={close}
    onKeyDown={e => e.stopPropagation()}>
    <div className="nc-dialog-title">
      <h3>{title}</h3><button type="button" className="nc-icon" onClick={close} aria-label={t('إغلاق', 'Close')}><X/></button>
    </div>
    {children}
  </dialog>
}

function Swatches({ current, change, base }: { current: string; change: (color: string) => void; base?: string }) {
  const all = base ? ['', ...colors] : colors
  return <div className="nc-row nc-swatches">
    {all.map(c => <button type="button" key={c} style={tint(c || base!)} aria-pressed={current === c}
      title={c || t('لون التقويم', 'Calendar color')} aria-label={c || t('لون التقويم', 'Calendar color')} className={!c ? 'nc-base' : ''}
      onClick={() => change(c)}>{current === c && <Check/>}</button>)}
    <label className="nc-picker" title={t('لون مخصص', 'Custom color')}>
      <Palette/><input type="color" aria-label={t('لون مخصص', 'Custom color')} value={current || base}
        onChange={e => change(e.target.value)}/>
    </label>
  </div>
}

export function Schedule(props: Props & {event:CalendarEvent, close:()=>void}){
  const {value}=props
  return <div className={'nc ns-event-wrapper'+(isLight(value.accent)?' nc-light':'')} dir={dir}
    style={{'--nc-accent':value.accent} as CSSProperties}>
    <EventDialog {...props} move={()=>{}}/>
  </div>
}

function EventDialog({ value, onChange, event, close, notes, openNote, addAlarm, move }: Props & {
  event: CalendarEvent; close: () => void; move: (d: Date) => void
}) {
  const [v, set] = useState(event)
  const [confirm, ask] = useState(false)
  const [reminder, remind] = useState(false)
  const [previousSlot, rememberSlot] = useState<TimeSlot>()
  const startField = useRef<HTMLInputElement>(null)
  const overlap = useMemo(() => timingConflict(value, v, new Date()),
    [value.events, value.calendars, v.id, v.start, v.end, v.day, v.allDay])
  const time = (key: string) => clockText(key, value.clock)
  const [error, warn] = useState('')
  const editing = value.events.some(e => e.id === event.id)
  const linked = notes.find(n => n.id === v.noteId)
  const group = value.calendars.find(c => c.id === v.calendarId)!
  const span = v.allDay && v.repeat === 'none'
  const draft = { ...v, title: v.title.trim(), start: v.start || '09:00', end: v.end || '10:00',
    until: v.repeat === 'none' ? '' : v.until, endDay: span ? v.endDay : v.day }
  const dirty = Object.keys(v).some(key => v[key as keyof CalendarEvent] !== event[key as keyof CalendarEvent])

  function patch(changes: Partial<CalendarEvent>) {
    warn('')
    ask(false)
    if ('start' in changes || 'end' in changes || 'day' in changes || 'allDay' in changes) rememberSlot(undefined)
    set({ ...v, ...changes })
  }
  function chooseSlot(slot: TimeSlot) {
    patch(slot)
    if (!previousSlot) rememberSlot({ start: v.start, end: v.end })
    startField.current?.focus({ preventScroll: true })
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (!draft.title) return warn(t('أدخل عنوان الموعد', 'Enter an event title.'))
    if (!v.allDay && v.end <= v.start) return warn(t('اختر وقت انتهاء بعد وقت البداية', 'Choose an end time after the start time.'))
    if (draft.endDay < v.day || (draft.until && draft.until < v.day)) return warn(t('تاريخ النهاية يسبق البداية', 'The end date must be on or after the start date.'))
    const alarm = reminder && nextReminder(draft, new Date())
    if (reminder && !alarm) return warn(t('لا يوجد موعد قادم لضبط المنبّه. غيّر الوقت أو أزل اختيار المنبّه.', 'This event has no upcoming occurrence. Change the time or uncheck the alarm option.'))
    const updated = editing ? value.events.map(item => item.id === draft.id ? draft : item) : [...value.events, draft]
    const d = asDate(draft.day)
    const hidden = (value.view === 'week' || value.view === 'month') && !value.days.includes(d.getDay())
    onChange({ ...value, events: updated, view: hidden ? 'day' : value.view,
      calendars: value.calendars.map(c => c.id === draft.calendarId ? { ...c, visible: true } : c) })
    if (!editing || event.day !== draft.day) move(d)
    close()
    if (alarm) addAlarm(draft.title, alarm, draft.noteId)
  }
  function remove() {
    onChange({ ...value, events: value.events.filter(item => item.id !== event.id) })
    close()
  }
  return <Modal title={editing ? t('تعديل الموعد', 'Edit event') : t('موعد جديد', 'New event')} close={close}>
    <form onSubmit={save}>
      <div className="nc-fields">
        <input dir="auto" aria-label={t('عنوان الموعد', 'Event title')} data-first placeholder={t('عنوان الموعد', 'Event title')} className="nc-event-title" required
          value={v.title} onChange={e => patch({ title: e.target.value })}/>
        <div className="nc-pair">
          <label>{t('التاريخ', 'Date')}<input type="date" min="1000-01-01" max="9999-12-31" value={v.day} required
            onChange={({ target: { value: day } }) => patch({ day, endDay: !span || v.day === v.endDay || day > v.endDay ? day : v.endDay })}/></label>
          <label>{t('التقويم', 'Calendar')}<select value={v.calendarId} onChange={e => patch({ calendarId: e.target.value })}>
            {value.calendars.map(c => <option key={c.id} value={c.id}>{calendarName(c)}</option>)}
          </select></label>
        </div>
        <label className="nc-check"><input type="checkbox" checked={v.allDay} onChange={e => patch({ allDay: e.target.checked })}/>{t('طوال اليوم', 'All day')}</label>
        {span && <label>{t('حتى تاريخ', 'End date')}<input type="date" required min={v.day} max="9999-12-31" value={v.endDay}
          onChange={e => patch({ endDay: e.target.value })}/></label>}
        {!v.allDay && <div className="nc-pair">
          <label>{t('من', 'From')}<input ref={startField} type="time" required value={v.start}
            onChange={({ target: { value: start } }) => patch({ start, end: start && start >= v.end ? timeKey(Math.min(minutes(start) + 60, 1439)) : v.end })}/></label>
          <label>{t('إلى', 'To')}<input type="time" required value={v.end} onChange={e => patch({ end: e.target.value })}/></label>
        </div>}
        {overlap ? <section className="nc-overlap" aria-label={t('تعارض المواعيد', 'Scheduling conflict')}>
          <div role="status"><CalendarClock/><span>{t('يتداخل مع', 'Overlaps with')} <strong dir="auto">{overlap.clashes[0].title}</strong>
            {' '}<bdi>{time(overlap.clashes[0].start)} – {time(overlap.clashes[0].end)}</bdi>
            {overlap.clashes.length > 1 && t(' ومواعيد أخرى', ' and other events')}</span></div>
          <small>{t('فحص المواعيد الظاهرة في ', 'Only visible events on ')}{shortDate.format(asDate(v.day))}{t(' فقط. يمكنك الحفظ رغم التداخل.', ' were checked. You can still save.')}</small>
          {overlap.alternatives.length > 0 && <div className="nc-free" aria-label={t('اقتراحات بنفس المدة', 'Alternative times of the same length')} role="group">
            <span>{t('بنفس المدة', 'Same duration')}</span>
            {overlap.alternatives.map(slot => <button key={slot.start} type="button" onClick={() => chooseSlot(slot)}
              aria-label={t('اختيار من ', 'Choose ') + time(slot.start) + t(' إلى ', ' to ') + time(slot.end)}>
              <bdi>{time(slot.start)} – {time(slot.end)}</bdi>
            </button>)}
          </div>}
        </section> : previousSlot && <div className="nc-rescheduled" role="status">
          <Check/><span>{t('تم تغيير الوقت. احفظ لتأكيده.', 'Time changed. Save to confirm.')}</span>
          <button type="button" onClick={() => chooseSlot(previousSlot)}><Undo2/>{t('تراجع', 'Undo')}</button>
        </div>}
        <div className="nc-pair">
          <label>{t('التكرار', 'Repeat')}<select value={v.repeat} onChange={e => patch({ repeat: e.target.value as Repeat })}>
            {(Object.keys(repeatLabels) as Repeat[]).map(r => <option key={r} value={r}>{repeatLabels[r]}</option>)}
          </select></label>
          {v.repeat !== 'none' && <label>{t('آخر يوم للتكرار (اختياري)', 'Repeat until (optional)')}<input type="date" min={v.day} max="9999-12-31"
            value={v.until} onChange={e => patch({ until: e.target.value })}/></label>}
        </div>
        {editing && event.repeat !== 'none' && <small>{t('يسري التعديل أو الحذف على جميع مرات التكرار.', 'Editing or deleting this event affects the entire series.')}</small>}
        <div className="nc-row">
          <select aria-label={t('ربط بملاحظة', 'Link to note')} value={v.noteId} onChange={e => patch({ noteId: e.target.value })}>
            <option value="">{t('ربط بملاحظة (اختياري)', 'Link to a note (optional)')}</option>
            {v.noteId && !linked && <option value={v.noteId}>{t('ملاحظة غير متاحة', 'Note unavailable')}</option>}
            {notes.map(n => <option key={n.id} value={n.id}>{n.title || t('بدون عنوان', 'Untitled')}</option>)}
          </select>
          {linked && !dirty && !reminder && <button type="button" className="nc-button"
            onClick={() => { close(); openNote(linked.id) }}><Link2/>{t('فتح', 'Open')}</button>}
        </div>
        <textarea dir="auto" rows={2} placeholder={t('تفاصيل أخرى', 'Additional details')} aria-label={t('تفاصيل أخرى', 'Additional details')} value={v.description} onChange={e => patch({ description: e.target.value })}/>
        <Swatches current={v.color} change={color => patch({ color })} base={group.color}/>
        <label className="nc-check"><input type="checkbox" checked={reminder} onChange={e => { remind(e.target.checked); warn('') }}/>
          <AlarmClock/>{t('إضافة منبّه مستقل لأقرب موعد', 'Set a separate alarm for the next occurrence')}{v.allDay && t(' في 9 صباحًا', ' at 9 AM')}
        </label>
        {error && <small role="alert">{error}</small>}
      </div>
      <div className="nc-actions">
        {confirm ? <>
          <strong>{event.repeat === 'none' ? t('حذف الموعد؟', 'Delete event?') : t('حذف السلسلة؟', 'Delete series?')}</strong>
          <button className="nc-button nc-danger" type="button" onClick={remove}>{t('تأكيد الحذف', 'Confirm deletion')}</button>
          <button className="nc-button" type="button" onClick={() => ask(false)}>{t('رجوع', 'Back')}</button>
        </> : <>
          {editing && <button className="nc-icon nc-danger" type="button" title={t('حذف الموعد', 'Delete event')} aria-label={t('حذف الموعد', 'Delete event')} onClick={() => ask(true)}><Trash2/></button>}
          <button className="nc-button" type="button" onClick={close}>{t('إلغاء', 'Cancel')}</button>
          <button className="nc-button nc-primary" type="submit">{t('حفظ الموعد', 'Save event')}</button>
        </>}
      </div>
    </form>
  </Modal>
}

function Settings({ value, onChange, close }: Pick<Props, 'value' | 'onChange'> & { close: () => void }) {
  const [s, set] = useState(() => ({ ...value, calendars: value.calendars.map(c => ({ ...c, name: calendarName(c) })) }))
  const patch = (delta: Partial<CalendarData>) => set({ ...s, ...delta })
  function toggle(n: number) {
    patch({ days: s.days.includes(n) ? s.days.filter(d => d !== n) : [...s.days, n] })
  }
  function save(e: FormEvent) {
    e.preventDefault()
    const calendars = s.calendars.map(c => {
      const original = value.calendars.find(group => group.id === c.id)
      return { ...c, name: original && calendarName(original) === c.name ? original.name : c.name.trim() }
    })
    onChange({ ...s, calendars })
    close()
  }
  return <Modal title={t('تخصيص التقويم', 'Customize calendar')} close={close}>
    <form onSubmit={save}>
      <div className="nc-fields">
        <div className="nc-pair">
          <label>{t('بداية الأسبوع', 'Week starts on')}<select value={s.weekStart} onChange={e => patch({ weekStart: Number(e.target.value) })}>
            {week.map((name, i) => <option value={i} key={name}>{name}</option>)}
          </select></label>
          <label>{t('عرض الوقت', 'Time format')}<select value={s.clock} onChange={e => patch({ clock: e.target.value as CalendarData['clock'] })}>
            <option value="12">{t('12 ساعة', '12-hour')}</option><option value="24">{t('24 ساعة', '24-hour')}</option>
          </select></label>
        </div>
        <label>{t('الأيام الظاهرة في عرض الشهر والأسبوع', 'Days shown in month and week views')}</label>
        <div className="nc-week-options">{order(s.weekStart).map(n => <button key={n} type="button"
          aria-pressed={s.days.includes(n)} disabled={s.days.length === 1 && s.days.includes(n)}
          aria-label={week[n]} title={week[n]} onClick={() => toggle(n)}>{dayLabels[n]}</button>)}</div>
        <label className="nc-check"><input type="checkbox" checked={s.compact} onChange={e => patch({ compact: e.target.checked })}/>{t('عرض مضغوط', 'Compact view')}</label>
        <label className="nc-check"><input type="checkbox" checked={s.showTimes} onChange={e => patch({ showTimes: e.target.checked })}/>{t('إظهار الوقت في بطاقات المواعيد', 'Show times on event cards')}</label>
        <label>{t('لون التقويم الرئيسي', 'Calendar accent color')}</label>
        <Swatches current={s.accent} change={accent => patch({ accent })}/>
        <div className="nc-divider"><strong>{t('تقويماتي', 'My calendars')}</strong>
          <button type="button" className="nc-link" onClick={() => patch({ calendars: [...s.calendars,
            { id: crypto.randomUUID(), name: '', color: colors[s.calendars.length % colors.length], visible: true }] })}>
            <Plus/>{t('إضافة تقويم', 'Add calendar')}
          </button>
        </div>
        {s.calendars.map(c => {
          const edit = (delta: Partial<typeof c>) => patch({ calendars: s.calendars.map(g => g.id === c.id ? { ...g, ...delta } : g) })
          const used = s.events.some(e => e.calendarId === c.id)
          return <div key={c.id} className="nc-row">
            <label className="nc-picker" style={{ backgroundColor: c.color }}>
              <input type="color" aria-label={t('لون ', 'Color for ') + c.name} value={c.color} onChange={e => edit({ color: e.target.value })}/>
            </label>
            <input dir="auto" required aria-label={t('اسم التقويم', 'Calendar name')} pattern={'.*\\S.*'} value={c.name} placeholder={t('اسم التقويم', 'Calendar name')} onChange={e => edit({ name: e.target.value })}/>
            <button className="nc-icon" type="button" title={c.visible ? t('إخفاء', 'Hide') : t('إظهار', 'Show')} aria-label={c.visible ? t('إخفاء', 'Hide') : t('إظهار', 'Show')}
              onClick={() => edit({ visible: !c.visible })}>{c.visible ? <Eye/> : <EyeOff/>}</button>
            <button className="nc-icon nc-danger" type="button" disabled={s.calendars.length === 1 || used}
              title={used ? t('انقل مواعيد التقويم قبل حذفه', 'Move the events before deleting this calendar') : t('حذف التقويم', 'Delete calendar')} aria-label={t('حذف التقويم', 'Delete calendar')}
              onClick={() => patch({ calendars: s.calendars.filter(g => g.id !== c.id) })}><Trash2/></button>
          </div>
        })}
      </div>
      <div className="nc-actions">
        <button type="button" className="nc-link" onClick={() => set({ ...defaultCalendar, events: s.events, calendars: s.calendars })}>{t('استعادة المظهر', 'Reset appearance')}</button>
        <button type="button" className="nc-button" onClick={close}>{t('إلغاء', 'Cancel')}</button>
        <button type="submit" className="nc-button nc-primary">{t('حفظ', 'Save')}</button>
      </div>
    </form>
  </Modal>
}
