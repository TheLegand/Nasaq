import {useEffect,useMemo,useState,type CSSProperties} from 'react'
import {AlarmClock, ArrowUpLeft, BookOpen, CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock3, FileText, ListChecks, Plus, Repeat2, Sun, Timer, Workflow, Zap} from 'lucide-react'
import {asDate,clockText,dayKey,minutes,shiftDay,startOfWeek,type CalendarEvent} from './calendarModel'
import {agenda,overlapping,type Entry} from './studioModel'
import {contents,dailyNote,type NoteRef,type Task} from './knowledge'
import {Btn} from './ui'
import type {Alarm} from './alarmModel'
import type {Space} from './model'
import type {Quick} from './Launcher'

const locale='ar-EG-u-ca-gregory-nu-latn'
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
  return <section className="ns-day" aria-label="مخطط اليوم">
    <div className="ns-day-content">
      <div className="ns-day-top">
        <div><span className="ns-day-date">{dateName.format(selected)}</span><h2>{weekday.format(selected)}</h2></div>
        <div className="ns-day-nav">
          <Btn title="الأسبوع السابق" onClick={()=>setDay(dayKey(shiftDay(selected,-7)))}><ChevronRight/></Btn>
          <button className="ns-today" onClick={()=>setDay(thisDay)}>اليوم</button>
          <Btn title="الأسبوع التالي" onClick={()=>setDay(dayKey(shiftDay(selected,7)))}><ChevronLeft/></Btn>
          <label className="ns-datepicker" title="انتقل إلى تاريخ"><CalendarDays size={18}/><input type="date" min="1001-01-01" max="9998-12-31" aria-label="اختيار تاريخ يومي" value={day} onChange={e=>{if(e.target.value&&e.target.validity.valid)setDay(e.target.value)}}/></label>
        </div>
      </div>
      <div className="ns-week" aria-label="أيام الأسبوع">
        {week.map(({date,key,items})=><button key={key} className={thisDay===key?'is-today':''} aria-pressed={key===day} aria-label={long.format(date)+'، '+items.length+' في الجدول'} onClick={()=>setDay(key)}>
          <span>{short.format(date)}</span><b>{date.getDate()}</b>
          <i aria-hidden="true">{Array.from(new Set(items.map(e=>e.color))).slice(0,3).map(c=><i key={c} style={{background:c}}/>)}</i>
        </button>)}
      </div>
      <div className="ns-day-grid">
        <div className="ns-day-agenda">
          <button className="ns-write" onClick={()=>capture({day})}>
            <Zap size={19}/>دوّن فكرة أو حدّد موعدًا…<kbd dir="ltr">Ctrl J</kbd>
          </button>
          <div className="ns-section"><Clock3/><h3>جدول اليوم</h3>
            <span className="ns-total">{list.length||''}</span>
            <Btn title="إضافة موعد لليوم المحدّد" onClick={()=>props.event(day)}><Plus/></Btn>
          </div>
          {!list.length?<div className="ns-free"><Sun size={28}/><strong>اليوم متاح</strong><p>لا توجد مواعيد ظاهرة أو منبّهات في هذا اليوم.</p>
            <button onClick={()=>props.event(day)}><CalendarPlus size={16}/> تحديد موعد</button></div>:
            <div className="ns-timeline">
              {list.map(e=>{
                const linked=byId.get(e.noteId)
                const later=conflicts.has(e)
                return <article key={(e.alarm?'a':'e')+e.id} className={(past(e)?'is-past ':'')+(e===next&&current?'is-next':'')} style={{'--entry':e.color} as CSSProperties}>
                  <time dir="auto">{e.time?clockText(e.time,calendar.clock):'طوال اليوم'}</time>
                  <i className="ns-dot"/>
                  <div>
                    <button className="ns-event" onClick={()=>e.event?editEvent(e.event):editAlarm(e.alarm!)} aria-label={'تعديل '+e.title}>
                      <strong dir="auto">{e.title}</strong>
                      <span>{e.alarm?<AlarmClock/>:!!e.event&&e.event.repeat!=='none'?<Repeat2/>:null}{e.label}
                      {e.event&&e.time&&<> · {minutes(e.event.end)-minutes(e.event.start)} د</>}{e===next&&current&&<em>{min>=minutes(e.time)?'الآن':'التالي'}</em>}{later&&<em className="ns-conflict">تداخل</em>}</span>
                    </button>
                    {linked&&<button className="ns-to-note" onClick={()=>open(linked.n.id)}><FileText/><bdi>{linked.n.data.title||'بدون عنوان'}</bdi><ArrowUpLeft/></button>}
                  </div>
                </article>
              })}
            </div>}
          {recent&&<button className="ns-resume" onClick={()=>open(recent.n.id)}>
            {recent.n.data.cover?<img src={recent.n.data.cover} alt=""/>:<span className="ns-paper" style={{background:recent.n.data.color}}><Workflow/></span>}
            <span><small>{related.length?'من جدولك':'آخر ملاحظة'} · {recent.b.title}</small><strong dir="auto">{recent.n.data.title||'بدون عنوان'}</strong></span><ArrowUpLeft size={20}/>
          </button>}
        </div>
        <div className="ns-day-tasks">
          <div className="ns-section"><ListChecks/><h3>مهامي</h3><span className="ns-total">{completed} من {tasks.length}</span>
            <Btn title="إضافة مهمة" onClick={()=>capture({kind:'task',day})}><Plus/></Btn>
          </div>
          {tasks.length>0&&<progress aria-label="المهام المكتملة" max={tasks.length} value={completed}/>}
          <div className="ns-filters ns-taskfilter">
            {([['all','كل القوائم'],['remaining','المتبقية'],['daily','دفتر اليوم']] as const).map(([f,label])=><button key={f} aria-pressed={f===filter} onClick={()=>change(f)}>{label}</button>)}
          </div>
          <div className="ns-checks">
            {visible.slice(0,limit).map(t=><div className={'ns-task'+(t.done?' is-done':'')} key={t.source.n.id+'-'+t.index}>
              <label><input type="checkbox" checked={t.done} onChange={e=>toggle(t,e.target.checked)} aria-label={t.text}/><span><Check size={13}/></span></label>
              <div>
                <button dir="auto" title="فتح الملاحظة الأصلية" onClick={()=>open(t.source.n.id)}>{t.text}</button>
                <small>{t.source.n.data.title||'بدون عنوان'}</small>
              </div>
              <Btn title={'جدولة '+t.text} onClick={()=>props.event(day,t.source.n.id,t.text)}><CalendarPlus/></Btn>
            </div>)}
            {visible.length>limit&&<button className="ns-show-more" onClick={()=>more(limit+20)}>عرض المزيد ({visible.length-limit})</button>}
            {!visible.length&&<p className="ns-no-tasks">{filter==='remaining'&&tasks.length?'أنجزت كل مهامك.':'أضف مهمة هنا أو اكتب قائمة مهام في ملاحظة.'}</p>}
          </div>
          <button className="ns-add-task" onClick={()=>capture({kind:'task',day})}><Plus size={16}/>مهمة في دفتر اليوم</button>
          <div className="ns-day-links">
            <button onClick={journal}><BookOpen/><span><b>دفتر اليوم</b><small>{journalText||'اكتب عن يومك'}</small></span><ArrowUpLeft/></button>
            <button onClick={()=>focus(record?.n.id||'')}><Timer/><span><b>جلسة تركيز</b><small>حدّد وقتًا لمهمّة واحدة</small></span><ArrowUpLeft/></button>
          </div>
        </div>
      </div>
    </div>
  </section>
}
