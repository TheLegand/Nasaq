import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  AlarmClock, AlarmClockPlus, BellRing, Check, Clock3, Copy, MoonStar, Music2, Pencil,
  Play, Plus, Square, Trash2, Volume2, X, FileText,
} from 'lucide-react'
import {
  advanceAlarms, alarmAt, arm, finishAlarm, isAlarm, melodies, nearestDate, newAlarm,
} from './alarmModel'
import type { Alarm, Melody } from './alarmModel'
import './alarms.css'

type Props = {
  value: Alarm[]
  onChange: (data: Alarm[]) => void
  visible: boolean
  request: { title: string; time: number; noteId?:string; existing?:Alarm } | null
  notes: {id:string; title:string}[]
  openNote: (id:string)=>void
  onRequestHandled: () => void
}

const weekdayOrder = [6, 0, 1, 2, 3, 4, 5]
const weekdays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const shortDays = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']
const dateLabel = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
const minutesText = (n: number) => n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتان' : n + (n < 11 ? ' دقائق' : ' دقيقة')

function dayLabel(a: Alarm) {
  if (a.snoozedUntil) return 'غفوة حتى ' + new Date(a.snoozedUntil).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
  if (a.missedAt) return 'فات الموعد في ' + shortDate.format(a.missedAt)
  if (a.days.length === 7) return 'كل يوم'
  if (a.days.length) return weekdayOrder.filter(d => a.days.includes(d)).map(d => weekdays[d]).join('، ')
  return shortDate.format(alarmAt(a))
}

// Keep the audio local. Each phrase layers a few sine partials with soft attacks
// and long decays. Schedule against the audio clock, independent of UI refreshes.
const phrases: Record<Melody, number[]> = {
  dawn: [293.66, 440, 554.37, 659.25, 493.88, 440, 329.63, 440],
  drops: [659.25, 987.77, 783.99, 0, 587.33, 880, 659.25, 0],
  keys: [196, 293.66, 369.99, 493.88, 220, 329.63, 440, 369.99],
}
let audio: AudioContext | undefined
function startAudio() {
  if (!audio || audio.state === 'closed') audio = new AudioContext()
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
  return audio
}

function play(a: Alarm, preview: boolean) {
  const ctx = startAudio()
  const master = ctx.createGain()
  master.connect(ctx.destination)
  const volume = a.volume / 100
  const fade = !preview && a.gradual
  master.gain.setValueAtTime(fade ? volume * 0.1 : volume, ctx.currentTime)
  if (fade) master.gain.linearRampToValueAtTime(volume, ctx.currentTime + 20)

  const playing = new Set<OscillatorNode>()
  const attack = a.sound === 'dawn' ? 0.18 : 0.035
  const decay = a.sound === 'drops' ? 2.8 : 4
  const interval = a.sound === 'keys' ? 0.72 : 0.92
  let next = ctx.currentTime + 0.03
  function schedule() {
    if (next > ctx.currentTime + 1) return
    next = Math.max(next, ctx.currentTime)
    phrases[a.sound].forEach((pitch, i) => {
      if (!pitch) return
      const at = next + i * interval
      const partials = a.sound === 'drops' ? [1, 2.01] : [1, 2, 3]
      partials.forEach((ratio, j) => {
        const osc = ctx.createOscillator()
        const env = ctx.createGain()
        const end = at + decay / (j + 1)
        osc.frequency.value = pitch * ratio
        env.gain.setValueAtTime(0, at)
        env.gain.linearRampToValueAtTime([0.25, 0.044, 0.018][j], at + attack)
        env.gain.exponentialRampToValueAtTime(0.0001, end)
        osc.connect(env).connect(master)
        osc.onended = () => playing.delete(osc)
        playing.add(osc)
        osc.start(at)
        osc.stop(end)
      })
    })
    next += 8 * interval
  }
  schedule()
  const handle = window.setInterval(schedule, 500)
  return () => {
    clearInterval(handle)
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.01)
    playing.forEach(osc => osc.stop(ctx.currentTime + 0.06))
    window.setTimeout(() => master.disconnect(), 90)
  }
}

function useAlarmScheduler(value: Alarm[], onChange: Props['onChange']) {
  // The parent may save map edits several times a second. Do not restart the
  // interval with every render or capture stale state while a modal is open.
  const latest = useRef({ value, onChange })
  useLayoutEffect(() => { latest.current = { value, onChange } })
  useEffect(() => {
    function check() {
      const current = latest.current
      const updated = advanceAlarms(current.value, Date.now())
      if (updated !== current.value) {
        current.value = updated
        current.onChange(updated)
      }
    }
    function unlock() {
      if (latest.current.value.some(a => a.enabled) && audio?.state !== 'running') startAudio()
    }
    check()
    const handle = window.setInterval(check, 1000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.clearInterval(handle)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
}

function Time({ time }: { time: string }) {
  const hour = Number(time.slice(0, 2))
  return <span className="alarm-time" dir="rtl">
    <b dir="ltr">{String(hour % 12 || 12).padStart(2, '0')}{time.slice(2, 5)}</b>
    <small>{hour < 12 ? 'ص' : 'م'}</small>
  </span>
}

function Banner({ next }: { next?: Alarm }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(handle)
  }, [])
  const target = new Date(next ? alarmAt(next) : now)
  const minutes = Math.ceil((+target - now) / 60_000)
  const countdown = !next ? '' : minutes < 2 ? 'خلال دقيقة' : minutes < 60 ? 'بعد ' + minutesText(minutes) : ''
  return <section className="alarm-banner">
    <div className="alarm-banner-copy">
      <div className="alarm-kicker">{next ? <AlarmClock size={18}/> : <Clock3 size={18}/>}
        {next ? 'المنبّه القادم' : 'الوقت الآن'}
      </div>
      <Time time={target.toTimeString().slice(0, 5)}/>
      <div className="alarm-when">{dateLabel.format(target)}{countdown && ' · ' + countdown}</div>
      {next && <strong dir="auto">{next.title || 'منبّه'}</strong>}
    </div>
    <svg className="alarm-hills" viewBox="0 0 480 210" aria-hidden="true">
      <circle cx="182" cy="119" r="74" fill="#ffca83" opacity=".24"/>
      <circle cx="182" cy="119" r="56" fill="#ffbe7a"/>
      <path d="M0 133Q42 95 87 130T180 139Q252 82 303 140T480 210H0Z" fill="#c1baff"/>
      <path d="M0 96Q69 87 123 139T245 169T420 210H0Z" fill="#a09aec"/>
      <path d="M0 210Q77 198 173 159T315 163T480 210Z" fill="#8884dd"/>
      <path d="M0 159Q74 125 167 176T364 210H0Z" fill="#6862bc"/>
      <g fill="none" stroke="#7169c0" strokeWidth="2.5" strokeLinecap="round">
        <path d="M267 59q8-1 14 6 2-8 12-11M304 37q6-1 10 4 2-6 9-8M70 57h38M94 48h27M321 96h28"/>
      </g>
    </svg>
  </section>
}

function Popup({ title, close, children }: { title: string; close?: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={dialog} dir="rtl" className="alarm-dialog" aria-label={title}
    onCancel={e => { e.preventDefault(); close?.() }}>
    {close && <header><h2>{title}</h2><button className="alarm-icon" aria-label="إغلاق" onClick={close}><X size={19}/></button></header>}
    {children}
  </dialog>
}

function EditAlarm({ initial, editing, paused, save, close, notes }: {
  notes: Props['notes']
  initial: Alarm; editing: boolean; paused: boolean; save: (a: Alarm) => void; close: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [pickedDate, setPickedDate] = useState(initial.date !== nearestDate(initial.time, Date.now()))
  const update = (patch: Partial<Alarm>) => { setDraft({ ...draft, ...patch }); setError('') }
  useEffect(() => {
    if (paused) setPreview(false)
    if (!preview || paused) return
    const stop = play(draft, true)
    const handle = window.setTimeout(() => setPreview(false), 8500)
    return () => { stop(); window.clearTimeout(handle) }
  }, [preview, paused, draft.sound, draft.volume])

  function submit(e: FormEvent) {
    e.preventDefault()
    const now = Date.now()
    if (!isAlarm(draft) || alarmAt(draft) <= now && !draft.days.length) {
      setError('اختَر تاريخًا ووقتًا في المستقبل.')
      return
    }
    startAudio()
    save(arm({ ...draft, title: draft.title.trim() || 'منبّه' }, true, now))
  }
  const toggleDay = (day: number) => update({
    days: draft.days.includes(day) ? draft.days.filter(d => d !== day) : [...draft.days, day],
  })
  const safeDate = draft.date && draft.time && Number.isFinite(alarmAt(draft))
  return <Popup title={editing ? 'تعديل المنبّه' : 'منبّه جديد'} close={close}>
    <form className="alarm-form" onSubmit={submit}>
      <div className="alarm-pair">
        <label>الوقت
          <input className="alarm-clock-input" dir="ltr" type="time" value={draft.time} required
            onChange={e => {
              const time = e.target.value
              update({ time, date: pickedDate || !time ? draft.date : nearestDate(time, Date.now()) })
            }}/>
        </label>
        <label>{draft.days.length ? 'بداية التكرار' : 'التاريخ'}
          <input type="date" dir="ltr" value={draft.date} required max="9999-12-31"
            onChange={e => { setPickedDate(true); update({ date: e.target.value }) }}/>
        </label>
      </div>
      <label>اسم المنبّه
        <input dir="auto" type="text" maxLength={100} value={draft.title} placeholder="منبّه"
          onChange={e => update({ title: e.target.value })}/>
      </label>
      <label>الملاحظة المرتبطة
        <select value={draft.noteId||''} onChange={e=>update({noteId:e.target.value||undefined})}>
          <option value="">بدون رابط</option>
          {draft.noteId&&!notes.some(n=>n.id===draft.noteId)&&<option value={draft.noteId}>ملاحظة غير متاحة</option>}
          {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
        </select>
      </label>
      <div className="alarm-repeat">
        <div className="alarm-inline">
          <span>التكرار</span>
          <button type="button" className="alarm-link" onClick={() => update({ days: draft.days.length === 7 ? [] : [...weekdayOrder] })}>
            {draft.days.length === 7 ? 'مرة واحدة' : 'كل يوم'}
          </button>
        </div>
        <div className="alarm-days" role="group" aria-label="أيام التكرار">
          {weekdayOrder.map(d => <button key={d} type="button" aria-label={weekdays[d]} aria-pressed={draft.days.includes(d)}
            onClick={() => toggleDay(d)}>{shortDays[d]}</button>)}
        </div>
        <small>{draft.days.length === 0 ? 'مرة واحدة' : safeDate ? 'أول رنين يوم ' + dateLabel.format(alarmAt(draft)) : 'اختر التاريخ والوقت'}</small>
      </div>
      <div className="alarm-pair">
        <div>
          <label htmlFor="alarm-sound">النغمة</label>
          <div className="alarm-tone">
            <select id="alarm-sound" value={draft.sound} onChange={e => update({ sound: e.target.value as Melody })}>
              {Object.entries(melodies).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button type="button" aria-label={preview ? 'إيقاف المعاينة' : 'معاينة النغمة'}
              onClick={() => { if (!preview) startAudio(); setPreview(!preview) }}>
              {preview ? <Square size={14} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}
            </button>
          </div>
        </div>
        <label>مدة الغفوة
          <select value={draft.snooze} onChange={e => update({ snooze: Number(e.target.value) })}>
            {[0, 1, 3, 5, 10, 15, 20, 30].map(n => <option key={n} value={n}>{n ? minutesText(n) : 'بدون غفوة'}</option>)}
          </select>
        </label>
      </div>
      <label className="alarm-volume"><Volume2 size={18}/>
        <input type="range" aria-label="مستوى الصوت" min={1} max={100} dir="ltr" value={draft.volume}
          onChange={e => update({ volume: Number(e.target.value) })}/>
        <span dir="ltr">{draft.volume}%</span>
      </label>
      <div className="alarm-inline">
        <span>رفع الصوت تدريجيًا</span>
        <button type="button" role="switch" aria-checked={draft.gradual} aria-label="رفع الصوت تدريجيًا" className="alarm-switch"
          onClick={() => update({ gradual: !draft.gradual })}/>
      </div>
      {error && <span className="alarm-error" role="alert">{error}</span>}
      <footer>
        <button type="submit" className="alarm-primary"><Check size={17}/>حفظ المنبّه</button>
        <button type="button" className="alarm-secondary" onClick={close}>إلغاء</button>
      </footer>
    </form>
  </Popup>
}

function Ringing({ alarm, done, open }: { alarm: Alarm; done: (snooze: boolean) => void; open?:()=>void }) {
  const [blocked, setBlocked] = useState(false)
  const notified = useRef(false)
  useEffect(() => {
    if (!notified.current) {
      notified.current = true
      window.nasaq?.ring(alarm.title)
    }
    const stop = play(alarm, false)
    const ctx = audio!
    const check = () => setBlocked(ctx.state !== 'running')
    check()
    ctx.addEventListener('statechange', check)
    return () => { stop(); ctx.removeEventListener('statechange', check) }
  }, [alarm])
  return <Popup title="رنين المنبّه">
    <div className="alarm-ringing">
      <span className="alarm-bell"><BellRing size={32}/></span>
      <Time time={new Date(alarm.ringingAt!).toTimeString().slice(0, 5)}/>
      <h2 dir="auto">{alarm.title}</h2>
      {open&&<button className="alarm-link" onClick={()=>{done(false);open()}}><FileText size={16}/> إيقاف وفتح الملاحظة</button>}
      {blocked && <button className="alarm-link" onClick={startAudio}>تشغيل النغمة</button>}
      {!!alarm.snooze && <button className="alarm-primary" onClick={() => done(true)}>
        <MoonStar size={18}/>غفوة لمدة {minutesText(alarm.snooze)}
      </button>}
      <button className={alarm.snooze ? 'alarm-secondary' : 'alarm-primary'} onClick={() => done(false)}>إيقاف المنبّه</button>
    </div>
  </Popup>
}

export default function Alarms({ value, onChange, visible, request, onRequestHandled, notes, openNote }: Props) {
  useAlarmScheduler(value, onChange)
  const [draft, setDraft] = useState<Alarm | null>(null)
  const [deleting, setDeleting] = useState<Alarm | null>(null)
  useEffect(() => {
    if (request) {
      setDraft(request.existing?arm(request.existing,true,Date.now()):{...newAlarm(request.title, request.time),noteId:request.noteId})
      onRequestHandled()
    }
  }, [request, onRequestHandled])
  const active = value.find(a => a.ringingAt)
  const ordered = visible ? [...value].sort((a, b) =>
    Number(b.enabled) - Number(a.enabled) || alarmAt(a) - alarmAt(b)) : []
  const replace = (alarm: Alarm) => onChange(value.map(a => a.id === alarm.id ? alarm : a))
  const editing = !!draft && value.some(a => a.id === draft.id)
  return <>
    {visible && <div className="alarms" dir="rtl">
      <div className="alarm-page">
        <Banner next={ordered.find(a => a.enabled)}/>
        <div className="alarm-inline alarm-list-header">
          <h2>كل المنبّهات</h2>
          <button className="alarm-primary" onClick={() => setDraft(newAlarm())}><Plus size={18}/>منبّه جديد</button>
        </div>
        {!value.length && <div className="alarm-empty">
          <AlarmClockPlus size={35} strokeWidth={1.6}/>
          <h3>لا توجد منبّهات بعد</h3>
          <p>أضف منبّهًا لمرة واحدة أو اختر أيام التكرار ونغمتك المفضّلة.</p>
        </div>}
        <div className="alarm-list">
          {ordered.map(a => <div key={a.id} className="alarm-row" data-enabled={a.enabled}>
            <button className="alarm-edit" aria-label={'تعديل ' + a.title} onClick={() => setDraft(arm(a, true, Date.now()))}>
              <Time time={a.time}/>
              <span className="alarm-details"><strong dir="auto">{a.title}</strong>
                <span className={a.missedAt ? 'alarm-error' : ''}>{dayLabel(a)}</span>
              </span>
              <span className="alarm-melody"><Music2 size={14}/>{melodies[a.sound]}</span>
              <Pencil size={15} className="alarm-pencil"/>
            </button>
            <div className="alarm-actions">
              {a.noteId&&notes.some(n=>n.id===a.noteId)&&<button className="alarm-icon" aria-label={'فتح ملاحظة '+a.title} title="فتح الملاحظة" onClick={()=>openNote(a.noteId!)}><FileText size={17}/></button>}
              <button className="alarm-switch" role="switch" aria-checked={a.enabled} aria-label={'تفعيل ' + a.title}
                onClick={() => replace(arm(a, !a.enabled, Date.now()))}/>
              <button className="alarm-icon" aria-label={'نسخ ' + a.title} title="نسخ" onClick={() => setDraft({ ...arm(a, true, Date.now()), id: crypto.randomUUID() })}>
                <Copy size={17}/>
              </button>
              <button className="alarm-icon alarm-delete" aria-label={'حذف ' + a.title} title="حذف" onClick={() => setDeleting(a)}><Trash2 size={17}/></button>
            </div>
          </div>)}
        </div>
        <p className="alarm-hint">{window.nasaq
          ? 'اترك الجهاز مستيقظًا ونسق قيد التشغيل، حتى لو كان في الخلفية.'
          : 'اترك هذه الصفحة مفتوحة والجهاز مستيقظًا لسماع المنبّهات.'}</p>
      </div>
    </div>}
    {draft && <EditAlarm key={draft.id} initial={draft} editing={editing} paused={!!active} notes={notes}
      close={() => setDraft(null)} save={alarm => {
        if (editing) replace(alarm)
        else onChange([...value, alarm])
        setDraft(null)
      }}/>}
    {deleting && <Popup title="حذف المنبّه؟" close={() => setDeleting(null)}>
      <p className="alarm-delete-message">سيُحذف منبّه «{deleting.title}» نهائيًا.</p>
      <footer>
        <button className="alarm-primary alarm-danger" onClick={() => {
          onChange(value.filter(a => a.id !== deleting.id))
          setDeleting(null)
        }}>حذف</button>
        <button className="alarm-secondary" onClick={() => setDeleting(null)}>إلغاء</button>
      </footer>
    </Popup>}
    {active && <Ringing key={active.id} alarm={active} done={snooze => replace(finishAlarm(active, snooze, Date.now()))}
      open={active.noteId&&notes.some(n=>n.id===active.noteId)?()=>openNote(active.noteId!):undefined}/>}
  </>
}
