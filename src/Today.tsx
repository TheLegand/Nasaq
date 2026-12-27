import {english,locale,t} from './i18n.ts'
import {useEffect,useMemo,useState,type CSSProperties} from 'react'
import {AlarmClock, ArrowUpLeft, ArrowUpRight, BookOpen, CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock3, FileText, ListChecks, Plus, Repeat2, Sun, Timer, Workflow, Zap} from 'lucide-react'
import {asDate,clockText,dayKey,minutes,shiftDay,startOfWeek,type CalendarEvent} from './calendarModel'
import {agenda,overlapping,type Entry} from './studioModel'
import {contents,dailyNote,type NoteRef,type Task} from './knowledge'
import {Btn} from './ui'
import type {Alarm} from './alarmModel'
import type {Space} from './model'
import type {Quick} from './Launcher'

const OpenArrow=english?ArrowUpRight:ArrowUpLeft
const short=new Intl.DateTimeFormat(locale,{weekday:'short'})
const dateName=new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric'})
const long=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'})
const weekday=new Intl.DateTimeFormat(locale,{weekday:'long'})
type Props={
  space:Space,notes:NoteRef[],open:(id:string)=>void,
  capture:(s:Quick)=>void,day:string,setDay:(d:string)=>void,journal:()=>void,
  event:(day:string,id?:string,title?:string)=>void,editEvent:(e:CalendarEvent)=>void,editAlarm:(a:Alarm)=>void,
  toggle:(task:Task,done:boolean)=>void,focus:(id:string)=>void
}
function tasksFor(notes:NoteRef[],day:string){
  const out:Task[]=[]
  for(const source of notes){
    const data=source.n.data
    if(data.kind!=='note'||(data.journalDay&&data.journalDay!==day))continue
    for(const line of contents(data).lines)out.push({...line,source})
  }
  // Preserve the reading order when an item is checked and its timestamp changes.
  return out.sort((a,b)=>Number(!!b.source.n.data.journalDay)-Number(!!a.source.n.data.journalDay))
}

export default function Today(props:Props){
  const {space,notes,open,capture,day,setDay,journal,editAlarm,editEvent,toggle,focus}=props
  const {calendar,alarms}=space
  const [now,setNow]=useState(()=>new Date())
  const [filter,change]=useState<'all'|'daily'|'remaining'>('all')
  const [limit,more]=useState(10)
  const start=startOfWeek(asDate(day),calendar.weekStart)
  const first=dayKey(start)
  const selected=asDate(day)
  const thisDay=dayKey(now)
  const week=useMemo(()=>Array.from({length:7},(_,i)=>{
    const date=shiftDay(asDate(first),i),key=dayKey(date)
    return {date,key,items:agenda(calendar,alarms,key)}
  }),[calendar,alarms,first])
  const list=week.find(d=>d.key===day)!.items
  const conflicts=useMemo(()=>overlapping(list),[list])
  const byId=useMemo(()=>new Map(notes.map(n=>[n.n.id,n])),[notes])
  const record=dailyNote(space.boards,day)
  const tasks=useMemo(()=>tasksFor(notes,day),[notes,day])
  const visible=tasks.filter(t=>filter==='all'||(filter==='daily'?!!t.source.n.data.journalDay:!t.done))
  const completed=tasks.filter(t=>t.done).length
  const current=day===thisDay
  const min=now.getHours()*60+now.getMinutes()
  const past=(e:Entry)=>day<thisDay||(current&&!!e.time&&minutes(e.event?.end||e.time)<=min)
  const next=list.find(e=>e.time&&!past(e))
  const related=list.map(e=>byId.get(e.noteId)).filter((n):n is NoteRef=>!!n)
  const recent=related.find(i=>i.n.data.cover)||related[0]||notes.filter(i=>i.n.data.kind==='note').sort((a,b)=>b.n.data.updated-a.n.data.updated)[0]
  const journalText=record?contents(record.n.data).text:''
  useEffect(()=>{
    const refresh=()=>setNow(new Date())
    const id=window.setInterval(refresh,20000)
    window.addEventListener('focus',refresh)
    return()=>{window.clearInterval(id);window.removeEventListener('focus',refresh)}
  },[])
  useEffect(()=>{more(10)},[day,filter])
  return <section className="ns-day" aria-label={t('مخطط اليوم', 'Daily planner')}>
    <div className="ns-day-content">
      <div className="ns-day-top">
        <div><span className="ns-day-date">{dateName.format(selected)}</span><h2>{weekday.format(selected)}</h2></div>
        <div className="ns-day-nav">
          <Btn title={t('الأسبوع السابق', 'Previous week')} onClick={()=>setDay(dayKey(shiftDay(selected,-7)))}>{english?<ChevronLeft/>:<ChevronRight/>}</Btn>
          <button className="ns-today" onClick={()=>setDay(thisDay)}>{t('اليوم', 'Today')}</button>
          <Btn title={t('الأسبوع التالي', 'Next week')} onClick={()=>setDay(dayKey(shiftDay(selected,7)))}>{english?<ChevronRight/>:<ChevronLeft/>}</Btn>
          <label className="ns-datepicker" title={t('انتقل إلى تاريخ', 'Go to date')}><CalendarDays size={18}/><input type="date" min="1001-01-01" max="9998-12-31" aria-label={t('اختيار تاريخ يومي', 'Choose a date')} value={day} onChange={e=>{if(e.target.value&&e.target.validity.valid)setDay(e.target.value)}}/></label>
        </div>
      </div>
      <div className="ns-week" aria-label={t('أيام الأسبوع', 'Days of the week')}>
        {week.map(({date,key,items})=><button key={key} className={thisDay===key?'is-today':''} aria-pressed={key===day} aria-label={long.format(date)+t('، ', ', ')+items.length+t(' في الجدول', ' scheduled')} onClick={()=>setDay(key)}>
          <span>{short.format(date)}</span><b>{date.getDate()}</b>
          <i aria-hidden="true">{Array.from(new Set(items.map(e=>e.color))).slice(0,3).map(c=><i key={c} style={{background:c}}/>)}</i>
        </button>)}
      </div>
      <div className="ns-day-grid">
        <div className="ns-day-agenda">
          <button className="ns-write" onClick={()=>capture({day})}>
            <Zap size={19}/>{t('دوّن فكرة أو حدّد موعدًا…', 'Capture an idea or schedule an event…')}<kbd dir="ltr">Ctrl J</kbd>
          </button>
          <div className="ns-section"><Clock3/><h3>{t('جدول اليوم', 'Schedule')}</h3>
            <span className="ns-total">{list.length||''}</span>
            <Btn title={t('إضافة موعد لليوم المحدّد', 'Add an event for this day')} onClick={()=>props.event(day)}><Plus/></Btn>
          </div>
          {!list.length?<div className="ns-free"><Sun size={28}/><strong>{t('اليوم متاح', 'Your day is open')}</strong><p>{t('لا توجد مواعيد ظاهرة أو منبّهات في هذا اليوم.', 'No visible events or alarms for this day.')}</p>
            <button onClick={()=>props.event(day)}><CalendarPlus size={16}/>{t('تحديد موعد', 'Schedule event')}</button></div>:
            <div className="ns-timeline">
              {list.map(e=>{
                const linked=byId.get(e.noteId)
                const later=conflicts.has(e)
                return <article key={(e.alarm?'a':'e')+e.id} className={(past(e)?'is-past ':'')+(e===next&&current?'is-next':'')} style={{'--entry':e.color} as CSSProperties}>
                  <time dir="auto">{e.time?clockText(e.time,calendar.clock):t('طوال اليوم', 'All day')}</time>
                  <i className="ns-dot"/>
                  <div>
                    <button className="ns-event" onClick={()=>e.event?editEvent(e.event):editAlarm(e.alarm!)} aria-label={t('تعديل ', 'Edit ')+e.title}>
                      <strong dir="auto">{e.title}</strong>
                      <span>{e.alarm?<AlarmClock/>:!!e.event&&e.event.repeat!=='none'?<Repeat2/>:null}{e.label}
                      {e.event&&e.time&&<> · {minutes(e.event.end)-minutes(e.event.start)} {t('د','min')}</>}{e===next&&current&&<em>{min>=minutes(e.time)?t('الآن', 'Now'):t('التالي', 'Next')}</em>}{later&&<em className="ns-conflict">{t('تداخل', 'Overlap')}</em>}</span>
                    </button>
                    {linked&&<button className="ns-to-note" onClick={()=>open(linked.n.id)}><FileText/><bdi>{linked.n.data.title||t('بدون عنوان', 'Untitled')}</bdi><OpenArrow/></button>}
                  </div>
                </article>
              })}
            </div>}
          {recent&&<button className="ns-resume" onClick={()=>open(recent.n.id)}>
            {recent.n.data.cover?<img src={recent.n.data.cover} alt=""/>:<span className="ns-paper" style={{background:recent.n.data.color}}><Workflow/></span>}
            <span><small>{related.length?t('من جدولك', 'On your schedule'):t('آخر ملاحظة', 'Recent note')} · {recent.b.title}</small><strong dir="auto">{recent.n.data.title||t('بدون عنوان', 'Untitled')}</strong></span><OpenArrow size={20}/>
          </button>}
        </div>
        <div className="ns-day-tasks">
          <div className="ns-section"><ListChecks/><h3>{t('مهامي', 'My tasks')}</h3><span className="ns-total">{completed} {t('من','of')} {tasks.length}</span>
            <Btn title={t('إضافة مهمة', 'Add task')} onClick={()=>capture({kind:'task',day})}><Plus/></Btn>
          </div>
          {tasks.length>0&&<progress aria-label={t('المهام المكتملة', 'Completed tasks')} max={tasks.length} value={completed}/>}
          <div className="ns-filters ns-taskfilter">
            {([['all',t('كل القوائم', 'All lists')],['remaining',t('المتبقية', 'Remaining')],['daily',t('دفتر اليوم', 'Daily note')]] as const).map(([f,label])=><button key={f} aria-pressed={f===filter} onClick={()=>change(f)}>{label}</button>)}
          </div>
          <div className="ns-checks">
            {visible.slice(0,limit).map(task=><div className={'ns-task'+(task.done?' is-done':'')} key={task.source.n.id+'-'+task.index}>
              <label><input type="checkbox" checked={task.done} onChange={e=>toggle(task,e.target.checked)} aria-label={task.text}/><span><Check size={13}/></span></label>
              <div>
                <button dir="auto" title={t('فتح الملاحظة الأصلية', 'Open original note')} onClick={()=>open(task.source.n.id)}>{task.text}</button>
                <small>{task.source.n.data.title||t('بدون عنوان', 'Untitled')}</small>
              </div>
              <Btn title={t('جدولة ', 'Schedule ')+task.text} onClick={()=>props.event(day,task.source.n.id,task.text)}><CalendarPlus/></Btn>
            </div>)}
            {visible.length>limit&&<button className="ns-show-more" onClick={()=>more(limit+20)}>{t('عرض المزيد','Show more')} ({visible.length-limit})</button>}
            {!visible.length&&<p className="ns-no-tasks">{filter==='remaining'&&tasks.length?t('أنجزت كل مهامك.', 'All tasks complete.'):t('أضف مهمة هنا أو اكتب قائمة مهام في ملاحظة.', 'Add a task here or start a checklist in a note.')}</p>}
          </div>
          <button className="ns-add-task" onClick={()=>capture({kind:'task',day})}><Plus size={16}/>{t('مهمة في دفتر اليوم', 'Add task to daily note')}</button>
          <div className="ns-day-links">
            <button onClick={journal}><BookOpen/><span><b>{t('دفتر اليوم', 'Daily note')}</b><small>{journalText||t('اكتب عن يومك', 'Write about your day')}</small></span><OpenArrow/></button>
            <button onClick={()=>focus(record?.n.id||'')}><Timer/><span><b>{t('جلسة تركيز', 'Focus session')}</b><small>{t('حدّد وقتًا لمهمّة واحدة', 'Set aside time for one task')}</small></span><OpenArrow/></button>
          </div>
        </div>
      </div>
    </div>
  </section>
}
