import {AlarmClock, ArrowUpLeft, ArrowUpRight, BookOpen, CalendarDays, CalendarPlus, CircleDot, FileText, Image, Link2, Timer, Workflow} from 'lucide-react'
import type {Alarm} from './alarmModel'
import type {CalendarEvent} from './calendarModel'
import {asDate,clockText} from './calendarModel'
import type {Space} from './model'
import type {NoteRef,Relation} from './knowledge'
import {contents} from './knowledge'
import {t,english,locale} from './i18n.ts'

const date=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'})
type ContextProps={
  source:NoteRef,items:Relation[],space:Space,open:(id:string)=>void,
  map:()=>void,addEvent:()=>void,event:(e:CalendarEvent)=>void,alarm:(a:Alarm)=>void,focus:()=>void
}
export function Connections({source,items,space,open,map,addEvent,event,alarm,focus}:ContextProps){
  const events=space.calendar.events.filter(e=>e.noteId===source.n.id).sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start))
  const alarms=space.alarms.filter(a=>a.noteId===source.n.id)
  return <aside className="ns-context" aria-label={t('روابط الملاحظة', 'Note links')}>
    <button className="ns-context-map" onClick={map} title={t('عرض على الخريطة', 'Show on map')}><Workflow/><span dir="auto">{source.b.title}</span>{english?<ArrowUpRight/>:<ArrowUpLeft/>}</button>
    <div className="ns-context-quick">
      <button onClick={addEvent}><CalendarPlus/>{t('جدولة', 'Schedule')}</button>
      <button onClick={focus} aria-label={t('جلسة تركيز', 'Focus session')}><Timer/>{t('جلسة تركيز', 'Focus')}</button>
    </div>
    {(!!events.length||!!alarms.length)&&<section>
      <h3>{t('المواعيد والمنبّهات', 'Events and alarms')}</h3>
      {events.map(e=><button key={e.id} className="ns-context-link" onClick={()=>event(e)}>
        <CalendarDays/><span><b dir="auto">{e.title}</b><small>{date.format(asDate(e.day))} · {e.allDay?t('طوال اليوم', 'All day'):clockText(e.start,space.calendar.clock)}{e.repeat!=='none'?t(' · متكرّر', ' · Recurring'):''}</small></span></button>)}
      {alarms.map(a=><button key={a.id} className="ns-context-link" onClick={()=>alarm(a)}>
        <AlarmClock/><span><b dir="auto">{a.title}</b><small>{clockText(a.time,space.calendar.clock)} · {a.enabled?t('مفعّل', 'On'):t('متوقف', 'Off')}</small></span></button>)}
    </section>}
    <section>
      <h3>{t('مرتبطة بهذه الملاحظة', 'Related notes')} <small>{items.length}</small></h3>
      {items.map(({source:{b,n},incoming,outgoing,wire})=>{
        const info=incoming&&outgoing?t('رابط متبادل', 'Linked both ways'):incoming?t('تشير إلى هنا', 'Links to this note'):outgoing?t('داخل النص', 'Linked in this note'):wire||t('وصلة على الخريطة', 'Map connection')
        return <button key={n.id} className="ns-context-link" title={contents(n.data).text.slice(0,180)||info} onClick={()=>open(n.id)}>
          {n.data.cover?<img src={n.data.cover} alt=""/>:incoming?<Link2/>:outgoing?<BookOpen/>:n.data.kind==='photo'?<Image/>:wire!==undefined?<CircleDot/>:<FileText/>}
          <span><b dir="auto">{n.data.title||t('بدون عنوان', 'Untitled')}</b><small>{info}{b.id!==source.b.id?' · '+b.title:''}</small></span>
        </button>
      })}
      {!items.length&&<p>{t('اربط بطاقة على الخريطة أو استخدم', 'Connect a card on the map or press')} <kbd dir="ltr">Ctrl K</kbd> {t('داخل النص. تظهر الروابط هنا في الاتجاهين.', 'while writing. Links in both directions appear here.')}</p>}
    </section>
  </aside>
}
