import {t as tr,locale} from './i18n'
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {AlarmClock, ArrowDown, ArrowLeft, ArrowUp, ArrowUpLeft, CalendarDays, CheckSquare2, CornerDownLeft, FileText, Image, MapPin, MonitorPlay, PenLine, Search, Settings2, SlidersHorizontal, Star, Sun, Timer, Workflow, X, Zap} from 'lucide-react'
import {Modal,BoardIcon,Btn} from './ui'
import type {Space} from './model'
import {asDate,dayKey,clockText,type CalendarEvent} from './calendarModel'
import {parseCapture,score,excerpt,textMatches,matchedTerm,normalize,ranker,type Capture,type CaptureKind} from './studioModel'
import {contents,type NoteRef} from './knowledge'
import type {Alarm} from './alarmModel'

export type Command='today'|'map'|'notes'|'calendar'|'alarms'|'favorites'|'settings'|'theme'|'newMap'|'task'|'note'|'alarm'|'event'|'focus'|'tour'|'journal'|'arrange'
type Category='all'|'notes'|'plans'|'commands'
const categories:[Category,string][]=[['all',tr("الكل","All")],['notes',tr("ملاحظات وخرائط","Notes and maps")],['plans',tr("مواعيد ومنبّهات","Events and alarms")],['commands',tr("أوامر","Commands")]]
const options=[
  ['task',tr("إضافة مهمة","Add a task"),tr("جديد قائمة مهام","new checklist tasks"),CheckSquare2],['note',tr("ملاحظة سريعة","Quick note"),tr("جديد فكرة","new idea"),PenLine],
  ['event',tr("جدولة موعد","Schedule an event"),tr("التقويم حدث جديد","calendar new appointment"),CalendarDays],['alarm',tr("ضبط منبّه","Set an alarm"),tr("تنبيه تذكير جديد","new alert reminder"),AlarmClock],
  ['today',tr("الانتقال إلى يومي","Go to Today"),tr("اليوم مواعيد مهام","today events tasks"),Sun],['journal',tr("فتح دفتر اليوم","Open daily note"),tr("مذكرات اليوميات كتابة","journal diary write"),FileText],
  ['tour',tr("جولة في الخريطة","Map tour"),tr("عرض تقديمي شرائح","presentation slides"),MonitorPlay],['focus',tr("جلسة تركيز","Focus session"),tr("مؤقت وقت بومودورو","timer time pomodoro"),Timer],
  ['arrange',tr("ترتيب الخريطة","Arrange map"),tr("تنظيم حسب الروابط شبكة توزيع","organize links grid layout"),Workflow],
  ['newMap',tr("إنشاء خريطة","Create a map"),tr("جديدة قالب","new template"),Workflow],['map',tr("العودة إلى الخريطة","Back to map"),tr("ملاحظات","notes"),MapPin],
  ['calendar',tr("فتح التقويم","Open calendar"),tr("تقويم","schedule"),CalendarDays],['alarms',tr("فتح المنبّهات","Open alarms"),tr("تنبيه","alert"),AlarmClock],
  ['favorites',tr("فتح المفضلة","Open favorites"),tr("نجمة","star"),Star],['notes',tr("كل الملاحظات","All notes"),tr("مكتبة","library"),FileText],
  ['theme',tr("تبديل المظهر","Switch theme"),tr("وضع داكن فاتح ليلي","dark light night mode"),SlidersHorizontal],['settings',tr("فتح الإعدادات","Open settings"),tr("نسخة احتياطية تفضيلات","backup preferences"),Settings2],
] as const
const fmt=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
type Result={tag:Category, rank:number, icon:ReactNode, name:string, detail:string, body?:string, type:string, pick:()=>void}
type Props={
  space:Space,notes:NoteRef[],close:()=>void,command:(id:Command)=>void,
  open:(id:string,find?:string)=>void,go:(id:string)=>void,editEvent:(e:CalendarEvent)=>void,editAlarm:(a:Alarm)=>void
}

function Match({text,term}:{text:string,term:string}){
  if(!term)return text
  const ranges=textMatches(text,matchedTerm(text,term))
  const out:ReactNode[]=[]
  let offset=0
  for(const {from,to} of ranges){
    out.push(text.slice(offset,from),<mark key={from}>{text.slice(from,to)}</mark>)
    offset=to
  }
  out.push(text.slice(offset))
  return out
}

export function Launcher({space,notes,close,command,open,go,editEvent,editAlarm}:Props){
  const [query,write]=useState('')
  const [cat,choose]=useState<Category>('all')
  const [cursor,select]=useState(0)
  const list=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const term=query.trim().replace(/^>/,'').trim()
  const current=query.trimStart().startsWith('>')?'commands':cat
  useEffect(()=>{input.current?.focus()},[])
  const recent=useMemo(()=>[...notes].sort((a,b)=>b.n.data.updated-a.n.data.updated),[notes])
  const boardKeys=useMemo(()=>new Map(space.boards.map(b=>[b.id,normalize(b.title)])),[space.boards])
  const hits=useMemo(()=>{
    const entries:Result[]=[]
    const add=(r:Result)=>{if(r.rank>0&&(current==='all'||r.tag===current))entries.push(r)}
    if(current==='all'||current==='notes'){
      const rankNote=ranker(term)
      for(const {b,n} of recent){
        const index=term?contents(n.data):undefined
        const rank=index?rankNote(index.titleKey,index.textKey,boardKeys.get(b.id)):120
        if(!rank)continue
        const body=index?.text||''
        add({tag:'notes',rank,icon:n.data.cover?<img src={n.data.cover} alt=""/>:n.data.kind==='photo'?<Image/>:<FileText/>,
          name:n.data.title||tr("بدون عنوان","Untitled"),body,detail:b.title,type:n.data.kind==='photo'?tr("صورة","Image"):tr("ملاحظة","Note"),
          pick:()=>open(n.id,term&&rank<700?matchedTerm(body,term):undefined)})
      }
      for(const b of space.boards)if(!b.removed)add({tag:'notes',rank:term?score(b.title,'',term):100,
        icon:<BoardIcon icon={b.icon}/>,name:b.title,detail:tr("خريطة الملاحظات","Note map"),type:tr("خريطة","Map"),pick:()=>go(b.id)})
    }
    if(current==='plans'||current==='all'){
      for(const e of space.calendar.events)add({tag:'plans',rank:term?score(e.title,e.description,term):90,icon:<CalendarDays/>,name:e.title,
        detail:fmt.format(asDate(e.day))+(e.allDay?'':' · '+clockText(e.start,space.calendar.clock)),body:e.description,type:tr("موعد","Event"),pick:()=>editEvent(e)})
      for(const a of space.alarms)add({tag:'plans',rank:term?score(a.title,a.time,term):90,icon:<AlarmClock/>,name:a.title,
        detail:clockText(a.time,space.calendar.clock)+' · '+(a.enabled?tr("مفعّل","On"):tr("متوقف","Off")),type:tr("منبّه","Alarm"),pick:()=>editAlarm(a)})
    }
    if(current==='commands'||current==='all')for(const [id,name,keywords,Icon] of options){
      if(!space.active&&(id==='tour'||id==='arrange'))continue
      add({tag:'commands',rank:term?score(name,keywords,term):['task','journal','tour','focus'].includes(id)?140:60,icon:<Icon/>,name,detail:'',type:tr("أمر","Command"),pick:()=>command(id)})
    }
    return entries.sort((a,b)=>b.rank-a.rank)
  },[term,current,space,recent,boardKeys,command,open,go,editEvent,editAlarm])
  const [limit,setLimit]=useState(40)
  const shown=useMemo(()=>hits.slice(0,limit).map(row=>{
    const snippet=term&&row.body?excerpt(row.body,term):''
    return snippet?{...row,detail:snippet,type:row.tag==='notes'?row.detail:row.type}:row
  }),[hits,term,limit])
  const active=Math.min(cursor,shown.length-1)
  useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'})},[active,current,term])
  const reset=()=>{select(0);setLimit(40);if(list.current)list.current.scrollTop=0}
  return <Modal title={tr("البحث والأوامر","Search and commands")} close={close} wide>
    <div className="ns-launch">
      <div className="ns-searchbar"><Search/><input ref={input} role="combobox" aria-autocomplete="list" aria-controls="ns-results"
        aria-expanded="true" aria-activedescendant={active>=0?'ns-result-'+active:undefined}
        placeholder={tr("ابحث في مساحتك، أو اكتب > للأوامر","Search your workspace or type > for commands")} aria-label={tr("البحث في المساحة","Search workspace")} value={query}
        onChange={e=>{write(e.target.value);reset()}} onKeyDown={e=>{
          if(e.nativeEvent.isComposing)return
          if(e.key==='Enter'&&active>=0){e.preventDefault();shown[active].pick()}
          if((e.key==='ArrowDown'||e.key==='ArrowUp')&&shown.length){
            e.preventDefault()
            if(e.key==='ArrowDown'&&active===shown.length-1&&hits.length>shown.length){setLimit(limit+40);select(active+1)}
            else select((active+(e.key==='ArrowUp'?-1:1)+shown.length)%shown.length)
          }
        }}/>
        {query&&<Btn title={tr("مسح البحث","Clear search")} onClick={()=>{write('');reset();input.current?.focus()}}><X/></Btn>}
      </div>
      <div className="ns-filters">{categories.map(([key,title])=><button key={key} aria-pressed={current===key} onClick={()=>{choose(key);write(term);reset();input.current?.focus()}}>{title}</button>)}</div>
      <div className="ns-results" ref={list} id="ns-results" role="listbox" aria-label={tr("النتائج","Results")}>
        {shown.map(({name,icon,type,detail,pick,tag},i)=><button type="button" tabIndex={-1} role="option" id={'ns-result-'+i} key={i} title={name}
          aria-selected={i===active} onMouseMove={()=>select(i)} onClick={pick}>
          <span className={'ns-result-icon is-'+tag}>{icon}</span>
          <span className="ns-result-copy"><strong dir="auto"><Match text={name} term={term}/></strong>{detail&&<small dir="auto"><Match text={detail} term={term}/></small>}</span>
          <span className="ns-result-type">{type}</span>{i===active&&<CornerDownLeft size={15}/>}
        </button>)}
      </div>
      {!hits.length?<p className="ns-nothing" role="status">{tr("لا توجد نتائج. جرّب كلمة أخرى أو غيّر القسم.","No results. Try another word or category.")}</p>:null}
      <footer className="ns-searchfoot"><span><ArrowUp/><ArrowDown/> {tr("للتنقّل","Navigate")}</span><span><CornerDownLeft/> {tr("فتح","Open")}</span><span className="grow"/>
        {hits.length>limit?<button onClick={()=>{setLimit(limit+40);input.current?.focus()}}>{tr("عرض المزيد","Show more")}</button>:<span>{hits.length} {tr("نتيجة","results")}</span>}</footer>
    </div>
  </Modal>
}

const types=[
  ['note',tr("ملاحظة","Note"),PenLine,tr("عنوان الفكرة، ثم التفاصيل في سطر جديد","Title on the first line, details below")],
  ['task',tr("مهمة","Task"),CheckSquare2,tr("مثال، شراء تذاكر القطار بكرة","Buy train tickets tomorrow")],
  ['event',tr("موعد","Event"),CalendarDays,tr("مثال، مراجعة المشروع الخميس الساعة ٣م","Project review on Thursday at 3 pm")],
  ['alarm',tr("منبّه","Alarm"),AlarmClock,tr("مثال، مراجعة الحجز بكرة ٥ ونص مساءً","Check my booking tomorrow at 5:30 pm")],
] as const
export type Quick={kind?:CaptureKind,day?:string,noteId?:string,start?:string}
export function CaptureBox({initial,space,notes,close,save}:{
  initial:Quick,space:Space,notes:NoteRef[],close:()=>void,save:(input:Capture,destination:string)=>void
}){
  const [query,write]=useState(initial.start||'')
  const [manual,choose]=useState(initial.kind)
  const [board,place]=useState(space.active)
  const [link,attach]=useState(initial.noteId||'')
  const ref=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>{ref.current?.focus()},[])
  const capture=parseCapture(query,manual||'note',new Date(),initial.day,!!manual)
  const {kind,title,error,time,day}=capture
  const timed=kind==='event'||kind==='alarm'
  const invalid=error==='time'?tr("راجع الوقت. مثال صالح 17:30 أو ٥م.","Enter a time such as 17:30 or 5 pm."):
    error==='date'?tr("اكتب تاريخًا واحدًا صالحًا مثل بكرة.","Enter one valid date, such as tomorrow."):
    kind==='alarm'&&title.length>100?tr("اختصر اسم المنبّه إلى 100 حرف حتى يظل النص كاملًا.","Shorten the alarm title to 100 characters."):
    kind==='event'&&time==='23:59'?tr("اختر موعدًا قبل 23:59 ليبقى وقت لنهايته في اليوم نفسه.","Choose a start time before 23:59 so the event can end on the same day."):''
  const submit=()=>{
    if(!title||invalid)return
    const fresh=parseCapture(query,manual||'note',new Date(),initial.day,!!manual)
    if(fresh.error)return
    save(fresh,kind==='note'?board:link)
  }
  const target=kind==='note'?tr("حفظ الملاحظة","Save note"):kind==='task'?tr("إضافة المهمة","Add task"):kind==='event'?tr("مراجعة الموعد","Review event"):tr("مراجعة المنبّه","Review alarm")
  return <Modal title={tr("إضافة سريعة","Quick capture")} close={close} wide>
    <div className="ns-capture">
      <div className="ns-filters ns-kinds">
        {types.map(([id,label,Icon])=><button key={id} aria-pressed={id===kind} onClick={()=>{
          if(!manual&&capture.kind!=='note'&&id!=='note')write(query.replace(/^\s*(?:remind\s+me\b|\S+)\s*/i,''))
          choose(id);ref.current?.focus()
        }}><Icon size={17}/>{label}</button>)}
      </div>
      <textarea ref={ref} dir="auto" value={query} maxLength={5000} rows={kind==='note'?4:2}
        placeholder={manual?types.find(t=>t[0]===manual)![3]:tr("اكتب فكرة، أو ابدأ بكلمة «موعد» أو «مهمة» أو «فكّرني»","Write an idea or start with “event”, “task” or “remind me”")}
        aria-label={tr("نص الإضافة السريعة","Quick capture text")} onChange={e=>write(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!e.shiftKey){e.preventDefault();submit()}}}/>
      {!manual&&!query&&<div className="ns-examples">{[tr("فكّرني بكرة الساعة ٥م أراجع الحجز","Remind me tomorrow at 5 pm to check my booking"),tr("مهمة تجهيز الحقيبة","Task Pack my bag")].map(s=><button key={s} onClick={()=>{write(s);ref.current?.focus()}}><Zap size={14}/>{s}</button>)}</div>}
      {kind!=='note'&&<div className="ns-parsed" aria-live="polite">
        {invalid?<span role="alert">{invalid}</span>:<>
          <CalendarDays size={19}/><div><strong dir="auto">{title||(timed?tr("اكتب عنوانًا","Enter a title"):tr("مهمة جديدة","New task"))}</strong><small>
            {day===dayKey(new Date())?tr("اليوم · ","Today · "):''}{fmt.format(asDate(day))}{timed&&<> · <bdi>{clockText(time,space.calendar.clock)}</bdi></>}
          </small></div>
        </>}
      </div>}
      {kind==='note'&&<label>{tr("احفظ في خريطة","Save to map")}<select value={board} onChange={e=>place(e.target.value)}>{!space.active&&<option value="">{tr('إنشاء خريطة جديدة مع الملاحظة','Create a new map with this note')}</option>}{space.boards.filter(b=>!b.removed).map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>}
      {timed&&<label>{tr("اربط بملاحظة","Link to note")}<select value={link} onChange={e=>attach(e.target.value)}><option value="">{tr("بدون رابط","No link")}</option>
        {notes.map(({b,n})=><option value={n.id} key={n.id}>{n.data.title||tr("بدون عنوان","Untitled")}{n.data.title!==b.title?' · '+b.title:''}</option>)}</select></label>}
      <div className="ns-submit"><small>{kind==='task'?tr("تُحفظ المهمة في دفتر اليوم المحدّد.","This task will be saved in the daily note for the selected date."):kind==='note'?tr("Shift + Enter لسطر جديد","Shift + Enter for a new line"):tr("يمكن تعديل التاريخ والوقت قبل الحفظ.","You can adjust the date and time before saving.")}</small>
      <button className="primary" disabled={!title||!!invalid} onClick={submit}>{target}{timed?<ArrowLeft/>:<ArrowUpLeft/>}</button></div>
    </div>
  </Modal>
}
