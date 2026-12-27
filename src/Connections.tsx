import {AlarmClock, ArrowUpLeft, BookOpen, CalendarDays, CalendarPlus, CircleDot, FileText, Image, Link2, Timer, Workflow} from 'lucide-react'
import type {Alarm} from './alarmModel'
import type {CalendarEvent} from './calendarModel'
import {asDate,clockText} from './calendarModel'
import type {Space} from './model'
import type {NoteRef,Relation} from './knowledge'
import {contents} from './knowledge'

const date=new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn',{day:'numeric',month:'short'})
type ContextProps={
  source:NoteRef,items:Relation[],space:Space,open:(id:string)=>void,
  map:()=>void,addEvent:()=>void,event:(e:CalendarEvent)=>void,alarm:(a:Alarm)=>void,focus:()=>void
}
export function Connections({source,items,space,open,map,addEvent,event,alarm,focus}:ContextProps){
  const events=space.calendar.events.filter(e=>e.noteId===source.n.id).sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start))
  const alarms=space.alarms.filter(a=>a.noteId===source.n.id)
  return <aside className="ns-context" aria-label="روابط الملاحظة">
    <button className="ns-context-map" onClick={map} title="عرض على الخريطة"><Workflow/><span>{source.b.title}</span><ArrowUpLeft/></button>
    <div className="ns-context-quick">
      <button onClick={addEvent}><CalendarPlus/>جدولة</button>
      <button onClick={focus}><Timer/>جلسة تركيز</button>
    </div>
    {(!!events.length||!!alarms.length)&&<section>
      <h3>المواعيد والمنبّهات</h3>
      {events.map(e=><button key={e.id} className="ns-context-link" onClick={()=>event(e)}>
        <CalendarDays/><span><b dir="auto">{e.title}</b><small>{date.format(asDate(e.day))} · {e.allDay?'طوال اليوم':clockText(e.start,space.calendar.clock)}{e.repeat!=='none'?' · متكرّر':''}</small></span></button>)}
      {alarms.map(a=><button key={a.id} className="ns-context-link" onClick={()=>alarm(a)}>
        <AlarmClock/><span><b dir="auto">{a.title}</b><small>{clockText(a.time,space.calendar.clock)} · {a.enabled?'مفعّل':'متوقف'}</small></span></button>)}
    </section>}
    <section>
      <h3>مرتبطة بهذه الملاحظة <small>{items.length}</small></h3>
      {items.map(({source:{b,n},incoming,outgoing,wire})=>{
        const info=incoming&&outgoing?'رابط متبادل':incoming?'تشير إلى هنا':outgoing?'داخل النص':wire||'وصلة على الخريطة'
        return <button key={n.id} className="ns-context-link" title={contents(n.data).text.slice(0,180)||info} onClick={()=>open(n.id)}>
          {n.data.cover?<img src={n.data.cover} alt=""/>:incoming?<Link2/>:outgoing?<BookOpen/>:n.data.kind==='photo'?<Image/>:wire!==undefined?<CircleDot/>:<FileText/>}
          <span><b dir="auto">{n.data.title||'بدون عنوان'}</b><small>{info}{b.id!==source.b.id?' · '+b.title:''}</small></span>
        </button>
      })}
      {!items.length&&<p>اربط بطاقة على الخريطة أو استخدم <kbd dir="ltr">Ctrl K</kbd> داخل النص. تظهر الروابط هنا في الاتجاهين.</p>}
    </section>
  </aside>
}
