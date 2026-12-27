import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import {
  AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Eye, EyeOff,
  CalendarClock, Link2, Palette, Plus, Repeat2, SlidersHorizontal, Trash2, Undo2, X,
} from 'lucide-react'
import {
  asDate, clockText, dayKey, defaultCalendar, minutes, nextReminder, occurs,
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

const week = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const views: Record<CalendarView, string> = { month: 'شهر', week: 'أسبوع', day: 'يوم', agenda: 'قائمة' }
const repeatLabels: Record<Repeat, string> = {
  none: 'بدون تكرار', daily: 'يوميًا', weekly: 'أسبوعيًا', monthly: 'شهريًا', yearly: 'سنويًا',
}
const colors = ['#6155e9', '#3579c8', '#178676', '#d07b28', '#d05773', '#9860bd']
const locale = 'ar-EG-u-ca-gregory-nu-latn'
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
  const title = view === 'day' ? longDate.format(date) + ' ' + date.getFullYear() :
    view === 'week' ? (start.getMonth() === end.getMonth() ? start.getDate() : shortDate.format(start)) +
      ' – ' + shortDate.format(end) + ' ' + end.getFullYear() :
    monthYear.format(date)
  const weekdays = order(weekStart).filter(i => days.includes(i))
  const list = useMemo(() => {
    const groups = new Map(calendars.filter(c => c.visible).map(c => [c.id, c]))
    const filtered: Item[] = []
    for (const event of events) {
      const group = groups.get(event.calendarId)
      if (group) filtered.push({ ...event, tint: event.color || group.color, group: group.name })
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
  return <section className={'nc' + (value.compact ? ' nc-compact' : '') + (isLight(value.accent) ? ' nc-light' : '')} dir="rtl"
    style={{ '--nc-accent': value.accent, '--nc-cols': columns } as CSSProperties} aria-label="التقويم">
    <div className="nc-tools">
      <div className="nc-row nc-navigate">
        <h2 aria-live="polite">
          <label className="nc-jump" title="الانتقال إلى تاريخ">
            {title}
            <input aria-label="الانتقال إلى تاريخ" type="date" min="1000-01-01" max="9999-12-31"
              value={dayKey(date)} onChange={e => {
                if (e.currentTarget.value && e.currentTarget.validity.valid) setDate(asDate(e.currentTarget.value))
              }}/>
          </label>
        </h2>
        <button className="nc-icon" title="السابق" aria-label="السابق" onClick={() => change(-1)}><ChevronRight/></button>
        <button className="nc-icon" title="التالي" aria-label="التالي" onClick={() => change(1)}><ChevronLeft/></button>
        <button className="nc-button" onClick={() => setDate(new Date())}>اليوم</button>
      </div>
      <div className="nc-switcher" role="group" aria-label="طريقة العرض">
        {(Object.keys(views) as CalendarView[]).map(v => <button key={v} aria-pressed={v === view}
          onClick={() => onChange({ ...value, view: v })}>{views[v]}</button>)}
      </div>
      <div className="nc-row">
        <button className="nc-icon nc-config" title="تخصيص التقويم" aria-label="تخصيص التقويم" onClick={() => setSettings(true)}><SlidersHorizontal/></button>
        <button className="nc-button nc-primary" onClick={() => actions.create(date)}><Plus/>موعد جديد</button>
      </div>
    </div>
    <div className="nc-filters">
      {calendars.map(c => <button key={c.id} className="nc-filter" style={tint(c.color)}
        aria-pressed={c.visible} title={c.visible ? 'إخفاء ' + c.name : 'عرض ' + c.name} onClick={() => filter(c.id)}>
        <i/>{c.name}
      </button>)}
      {!visible && <button className="nc-link" onClick={() => onChange({
        ...value, calendars: calendars.map(c => ({ ...c, visible: true })),
      })}>إظهار الكل</button>}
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
  const time = item.allDay ? 'طوال اليوم' : clockText(item.start, actions.value.clock)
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
      {weekdays.map(n => <div key={n} className="nc-weekday">{week[n]}</div>)}
      {schedule.map(d => <div key={d.key} className={'nc-cell' + (date.getMonth() !== d.date.getMonth() ? ' nc-outside' : '') +
        (d.key === actions.today ? ' nc-today' : '')}>
        <button className="nc-create" aria-label={'موعد جديد في ' + longDate.format(d.date)} onClick={() => actions.create(d.date)}><Plus/></button>
        <DayButton d={d} actions={actions}/>
        {d.items.slice(0, limit).map(e => <EventChip key={e.id} item={e} actions={actions}/>)}
        {d.items.length > limit && <button className="nc-more" onClick={() => actions.select(d.date)}>
          +{d.items.length - limit} أخرى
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
      container.scrollLeft = Math.min(0, container.clientWidth / 2 - (selectedIndex + .5) * column.offsetWidth - 66)
    }
  }, [hour, selected, initialHour, selectedIndex])
  return <div className="nc-board nc-scroll" ref={scroller}>
    <div className="nc-grid" style={{ '--nc-hour': hour + 'px' } as CSSProperties}>
      <div className="nc-grid-heading">
        <div className="nc-hour-title">{hasAllDay ? 'طوال اليوم' : <Clock3/>}</div>
        {schedule.map(d => <div key={d.key} className="nc-column-name">
          <div>{week[d.date.getDay()]} <DayButton d={d} actions={actions}/></div>
          {d.items.filter(e => e.allDay).map(e => <EventChip key={e.id} item={e} actions={actions}/>)}
        </div>)}
      </div>
      <div className="nc-grid-body">
        <div>{hours.map(h => <div key={h} className="nc-hour">{time(timeKey(h * 60))}</div>)}</div>
        {schedule.map(d => <div key={d.key} className={'nc-day' + (d.key === actions.today ? ' nc-today' : '')}>
          {hours.map(h => <button key={h} className="nc-slot" onClick={() => actions.create(d.date, h)}
            aria-label={'موعد جديد ' + longDate.format(d.date) + ' ' + time(timeKey(h * 60))}/>)}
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
      <CalendarDays/><h3>لا توجد مواعيد ظاهرة هذا الشهر</h3>
      <button className="nc-button" onClick={() => actions.create(date)}><Plus/>إضافة موعد</button>
    </div>}
    {days.map(d => <div key={d.key}>
      <div className="nc-date-line"><DayButton d={d} actions={actions}/>{week[d.date.getDay()]}</div>
      {d.items.map(item => <button key={item.id} className="nc-entry" style={tint(item.tint)} onClick={() => actions.edit(item)}>
        <time>{item.allDay ? 'طوال اليوم' : time(item.start) + ' – ' + time(item.end)}</time>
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
      <h3>{title}</h3><button type="button" className="nc-icon" onClick={close} aria-label="إغلاق"><X/></button>
    </div>
    {children}
  </dialog>
}

function Swatches({ current, change, base }: { current: string; change: (color: string) => void; base?: string }) {
  const all = base ? ['', ...colors] : colors
  return <div className="nc-row nc-swatches">
    {all.map(c => <button type="button" key={c} style={tint(c || base!)} aria-pressed={current === c}
      title={c || 'لون التقويم'} aria-label={c || 'لون التقويم'} className={!c ? 'nc-base' : ''}
      onClick={() => change(c)}>{current === c && <Check/>}</button>)}
    <label className="nc-picker" title="لون مخصص">
      <Palette/><input type="color" aria-label="لون مخصص" value={current || base}
        onChange={e => change(e.target.value)}/>
    </label>
  </div>
}

export function Schedule(props: Props & {event:CalendarEvent, close:()=>void}){
  const {value}=props
  return <div className={'nc ns-event-wrapper'+(isLight(value.accent)?' nc-light':'')} dir="rtl"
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
    if (!draft.title) return warn('أدخل عنوان الموعد')
    if (!v.allDay && v.end <= v.start) return warn('اختر وقت انتهاء بعد وقت البداية')
    if (draft.endDay < v.day || (draft.until && draft.until < v.day)) return warn('تاريخ النهاية يسبق البداية')
    const alarm = reminder && nextReminder(draft, new Date())
    if (reminder && !alarm) return warn('لا يوجد موعد قادم لضبط المنبّه. غيّر الوقت أو أزل اختيار المنبّه.')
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
  return <Modal title={editing ? 'تعديل الموعد' : 'موعد جديد'} close={close}>
    <form onSubmit={save}>
      <div className="nc-fields">
        <input aria-label="عنوان الموعد" data-first placeholder="عنوان الموعد" className="nc-event-title" required
          value={v.title} onChange={e => patch({ title: e.target.value })}/>
        <div className="nc-pair">
          <label>التاريخ<input type="date" min="1000-01-01" max="9999-12-31" value={v.day} required
            onChange={({ target: { value: day } }) => patch({ day, endDay: !span || v.day === v.endDay || day > v.endDay ? day : v.endDay })}/></label>
          <label>التقويم<select value={v.calendarId} onChange={e => patch({ calendarId: e.target.value })}>
            {value.calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        </div>
        <label className="nc-check"><input type="checkbox" checked={v.allDay} onChange={e => patch({ allDay: e.target.checked })}/>طوال اليوم</label>
        {span && <label>حتى تاريخ<input type="date" required min={v.day} max="9999-12-31" value={v.endDay}
          onChange={e => patch({ endDay: e.target.value })}/></label>}
        {!v.allDay && <div className="nc-pair">
          <label>من<input ref={startField} type="time" required value={v.start}
            onChange={({ target: { value: start } }) => patch({ start, end: start && start >= v.end ? timeKey(Math.min(minutes(start) + 60, 1439)) : v.end })}/></label>
          <label>إلى<input type="time" required value={v.end} onChange={e => patch({ end: e.target.value })}/></label>
        </div>}
        {overlap ? <section className="nc-overlap" aria-label="تعارض المواعيد">
          <div role="status"><CalendarClock/><span>يتداخل مع <strong dir="auto">{overlap.clashes[0].title}</strong>
            {' '}<bdi>{time(overlap.clashes[0].start)} – {time(overlap.clashes[0].end)}</bdi>
            {overlap.clashes.length > 1 && ' ومواعيد أخرى'}</span></div>
          <small>فحص المواعيد الظاهرة في {shortDate.format(asDate(v.day))} فقط. يمكنك الحفظ رغم التداخل.</small>
          {overlap.alternatives.length > 0 && <div className="nc-free" aria-label="اقتراحات بنفس المدة" role="group">
            <span>بنفس المدة</span>
            {overlap.alternatives.map(slot => <button key={slot.start} type="button" onClick={() => chooseSlot(slot)}
              aria-label={'اختيار من ' + time(slot.start) + ' إلى ' + time(slot.end)}>
              <bdi>{time(slot.start)} – {time(slot.end)}</bdi>
            </button>)}
          </div>}
        </section> : previousSlot && <div className="nc-rescheduled" role="status">
          <Check/><span>تم تغيير الوقت. احفظ لتأكيده.</span>
          <button type="button" onClick={() => chooseSlot(previousSlot)}><Undo2/>تراجع</button>
        </div>}
        <div className="nc-pair">
          <label>التكرار<select value={v.repeat} onChange={e => patch({ repeat: e.target.value as Repeat })}>
            {(Object.keys(repeatLabels) as Repeat[]).map(r => <option key={r} value={r}>{repeatLabels[r]}</option>)}
          </select></label>
          {v.repeat !== 'none' && <label>آخر يوم للتكرار (اختياري)<input type="date" min={v.day} max="9999-12-31"
            value={v.until} onChange={e => patch({ until: e.target.value })}/></label>}
        </div>
        {editing && event.repeat !== 'none' && <small>يسري التعديل أو الحذف على جميع مرات التكرار.</small>}
        <div className="nc-row">
          <select aria-label="ربط بملاحظة" value={v.noteId} onChange={e => patch({ noteId: e.target.value })}>
            <option value="">ربط بملاحظة (اختياري)</option>
            {v.noteId && !linked && <option value={v.noteId}>ملاحظة غير متاحة</option>}
            {notes.map(n => <option key={n.id} value={n.id}>{n.title || 'بدون عنوان'}</option>)}
          </select>
          {linked && !dirty && !reminder && <button type="button" className="nc-button"
            onClick={() => { close(); openNote(linked.id) }}><Link2/>فتح</button>}
        </div>
        <textarea rows={2} placeholder="تفاصيل أخرى" aria-label="تفاصيل أخرى" value={v.description} onChange={e => patch({ description: e.target.value })}/>
        <Swatches current={v.color} change={color => patch({ color })} base={group.color}/>
        <label className="nc-check"><input type="checkbox" checked={reminder} onChange={e => { remind(e.target.checked); warn('') }}/>
          <AlarmClock/>إضافة منبّه مستقل لأقرب موعد{v.allDay && ' في 9 صباحًا'}
        </label>
        {error && <small role="alert">{error}</small>}
      </div>
      <div className="nc-actions">
        {confirm ? <>
          <strong>حذف {event.repeat === 'none' ? 'الموعد' : 'السلسلة'}؟</strong>
          <button className="nc-button nc-danger" type="button" onClick={remove}>تأكيد الحذف</button>
          <button className="nc-button" type="button" onClick={() => ask(false)}>رجوع</button>
        </> : <>
          {editing && <button className="nc-icon nc-danger" type="button" title="حذف الموعد" aria-label="حذف الموعد" onClick={() => ask(true)}><Trash2/></button>}
          <button className="nc-button" type="button" onClick={close}>إلغاء</button>
          <button className="nc-button nc-primary" type="submit">حفظ الموعد</button>
        </>}
      </div>
    </form>
  </Modal>
}

function Settings({ value, onChange, close }: Pick<Props, 'value' | 'onChange'> & { close: () => void }) {
  const [s, set] = useState(value)
  const patch = (delta: Partial<CalendarData>) => set({ ...s, ...delta })
  function toggle(n: number) {
    patch({ days: s.days.includes(n) ? s.days.filter(d => d !== n) : [...s.days, n] })
  }
  function save(e: FormEvent) {
    e.preventDefault()
    onChange({ ...s, calendars: s.calendars.map(c => ({ ...c, name: c.name.trim() })) })
    close()
  }
  return <Modal title="تخصيص التقويم" close={close}>
    <form onSubmit={save}>
      <div className="nc-fields">
        <div className="nc-pair">
          <label>بداية الأسبوع<select value={s.weekStart} onChange={e => patch({ weekStart: Number(e.target.value) })}>
            {week.map((name, i) => <option value={i} key={name}>{name}</option>)}
          </select></label>
          <label>عرض الوقت<select value={s.clock} onChange={e => patch({ clock: e.target.value as CalendarData['clock'] })}>
            <option value="12">12 ساعة</option><option value="24">24 ساعة</option>
          </select></label>
        </div>
        <label>الأيام الظاهرة في عرض الشهر والأسبوع</label>
        <div className="nc-week-options">{order(s.weekStart).map(n => <button key={n} type="button"
          aria-pressed={s.days.includes(n)} disabled={s.days.length === 1 && s.days.includes(n)}
          onClick={() => toggle(n)}>{week[n]}</button>)}</div>
        <label className="nc-check"><input type="checkbox" checked={s.compact} onChange={e => patch({ compact: e.target.checked })}/>عرض مضغوط</label>
        <label className="nc-check"><input type="checkbox" checked={s.showTimes} onChange={e => patch({ showTimes: e.target.checked })}/>إظهار الوقت في بطاقات المواعيد</label>
        <label>لون التقويم الرئيسي</label>
        <Swatches current={s.accent} change={accent => patch({ accent })}/>
        <div className="nc-divider"><strong>تقويماتي</strong>
          <button type="button" className="nc-link" onClick={() => patch({ calendars: [...s.calendars,
            { id: crypto.randomUUID(), name: '', color: colors[s.calendars.length % colors.length], visible: true }] })}>
            <Plus/>إضافة تقويم
          </button>
        </div>
        {s.calendars.map(c => {
          const edit = (delta: Partial<typeof c>) => patch({ calendars: s.calendars.map(g => g.id === c.id ? { ...g, ...delta } : g) })
          const used = s.events.some(e => e.calendarId === c.id)
          return <div key={c.id} className="nc-row">
            <label className="nc-picker" style={{ backgroundColor: c.color }}>
              <input type="color" aria-label={'لون ' + c.name} value={c.color} onChange={e => edit({ color: e.target.value })}/>
            </label>
            <input required aria-label="اسم التقويم" pattern={'.*\\S.*'} value={c.name} placeholder="اسم التقويم" onChange={e => edit({ name: e.target.value })}/>
            <button className="nc-icon" type="button" title={c.visible ? 'إخفاء' : 'إظهار'} aria-label={c.visible ? 'إخفاء' : 'إظهار'}
              onClick={() => edit({ visible: !c.visible })}>{c.visible ? <Eye/> : <EyeOff/>}</button>
            <button className="nc-icon nc-danger" type="button" disabled={s.calendars.length === 1 || used}
              title={used ? 'انقل مواعيد التقويم قبل حذفه' : 'حذف التقويم'} aria-label="حذف التقويم"
              onClick={() => patch({ calendars: s.calendars.filter(g => g.id !== c.id) })}><Trash2/></button>
          </div>
        })}
      </div>
      <div className="nc-actions">
        <button type="button" className="nc-link" onClick={() => set({ ...defaultCalendar, events: s.events, calendars: s.calendars })}>استعادة المظهر</button>
        <button type="button" className="nc-button" onClick={close}>إلغاء</button>
        <button type="submit" className="nc-button nc-primary">حفظ</button>
      </div>
    </form>
  </Modal>
}
