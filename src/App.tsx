import {useState,useRef,useEffect,useMemo,lazy,Suspense,type CSSProperties} from 'react'
import {PanelRight,Plus,ChevronLeft,Search,Workflow,AlarmClock,Star,CalendarDays,Trash2,Settings2,FileText,FolderOpen,Ellipsis,CloudCheck,CloudAlert,Save,PenLine,ImageDown,ArchiveRestore,Download,Check,HelpCircle,Menu,ArrowUpLeft,MousePointer2,Keyboard,HardDrive,Palette, X} from 'lucide-react'
import {Sun,Moon,LayoutGrid,Rows3,ArrowDownToLine} from 'lucide-react'
import {createBoard,choices,type Layout} from './templates'
import {Preferences,startPage,useAppearance,useUpdates} from './Preferences'
import {board,type Board,type Space,type Card,type Tile} from './model'
import {save,parseBackup,saveRestoredNote,forgetVersions} from './storage'
import {snapshot,type RevisionBody} from './historyModel'
import {download} from './images'
import {BoardIcon,Btn,Modal,boardIcons} from './ui'
import NoteMap,{type MapAPI} from './Map'
import {Properties} from './Properties'
import Alarms from './Alarms'
import Calendar,{Schedule,makeEvent} from './Calendar'
import {CalendarCheck,MonitorPlay,Zap} from 'lucide-react'
import {asDate,dayKey,minutes,timeKey,type CalendarEvent} from './calendarModel'
import type {Alarm} from './alarmModel'
import {CaptureBox,Launcher,type Command,type Quick} from './Launcher'
import {Connections} from './Connections'
import {FocusDesk} from './FocusDesk'
import {Tour} from './Tour'
import {ArrangeDialog} from './ArrangeDialog'
import Today from './Today'
import {contents,connections,escapeText,putCard,setTask,writeJournal,type Task} from './knowledge'
import {accentShade,normalize,type Capture} from './studioModel'
const loadEditor=()=>import('./Editor')
const Editor=lazy(loadEditor)

const tabs={today:'يومي',map:'خريطة الملاحظات',notes:'كل الملاحظات',calendar:'التقويم',alarms:'المنبّهات',favorites:'المفضلة',trash:'سلة المحذوفات'}
const icons={today:CalendarCheck,map:Workflow,notes:FileText,calendar:CalendarDays,alarms:AlarmClock,favorites:Star,trash:Trash2}
type Tab=keyof typeof tabs
type Dialog='quick'|'tour'|'arrange'|'create'|'rename'|'search'|'delete'|'help'|'settings'|'data'|'update'|'import'|'remove'|'quit'
type Snapshot={boards:Board[],active:string,fit?:boolean}
type Item={n:Tile,b:Board}
const noteType=(n:Tile)=>n.data.kind==='note'||n.data.kind==='photo'
const fold=normalize
const hotkey=(e:KeyboardEvent)=>e.ctrlKey||e.metaKey
function listing(space:Space){return space.boards.flatMap(b=>b.nodes.map(n=>({b,n})))}

export default function App({initial}:{initial:Space}){
  const [s,setState]=useState(initial)
  const appearance=useAppearance()
  const release=useUpdates()
  const updateAvailable=['available','ready','downloading'].includes(release.state.phase)
  const [compact,compactMode]=useState(()=>localStorage.getItem('library-view')==='rows')
  const [order,sortBy]=useState('recent')
  const current=useRef(initial)
  const [tab,setTab]=useState<Tab>(startPage)
  const [collapsed,collapse]=useState(false)
  const [drawer,mobile]=useState(false)
  const [focus,toggleFocus]=useState(false)
  const [dialog,show]=useState<Dialog>()
  const [more,menu]=useState(false)
  const [editor,edit]=useState('')
  const [initialFind,setInitialFind]=useState<string>()
  const [editorGeneration,reopen]=useState(0)
  const [target,targetId]=useState('')
  const [trail,trace]=useState<string[]>([])
  const [query,search]=useState('')
  const [quick,draft]=useState<Quick>({})
  const [scheduled,schedule]=useState<CalendarEvent>()
  const [focusing,setFocusing]=useState<{id:string}>()
  const [editorSlot,setEditorSlot]=useState<HTMLSpanElement|null>(null)
  const [today,rollDay]=useState(()=>dayKey(new Date()))
  const [planning,plan]=useState('')
  const day=planning||today
  const setDay=(value:string)=>plan(value===dayKey(new Date())?'':value)
  useEffect(()=>{
    const updateDay=()=>rollDay(dayKey(new Date()))
    const id=window.setInterval(updateDay,30000)
    window.addEventListener('focus',updateDay)
    return()=>{window.clearInterval(id);window.removeEventListener('focus',updateDay)}
  },[])
  const [filter,filterBoard]=useState('')
  const [pending,pendingImport]=useState<Space>()
  const [restoreCount,restored]=useState(0)
  const [request,alarmRequest]=useState<{time:number,title:string,noteId?:string,existing?:Alarm}|null>(null)
  const [snack,toast]=useState('')
  const [status,mark]=useState<'saving'|'ok'|'error'>('ok')
  const clock=useRef<number>(0), rev=useRef(0)
  const moveSave=useRef<number>(0)
  const prev=useRef<Snapshot[]>([]),next=useRef<Snapshot[]>([]),last=useRef('')
  const file=useRef<HTMLInputElement>(null)
  const map=useRef<MapAPI>(null)
  const [viewRequest,requestView]=useState<{board:string,node?:string}>()
  const maps=s.boards.filter(b=>!b.removed)
  const active=maps.find(b=>b.id===s.active)||maps[0]
  const cards=useMemo(()=>listing(s),[s.boards])
  const alive=useMemo(()=>cards.filter(({n,b})=>!n.data.removed&&!b.removed),[cards])
  const notes=useMemo(()=>alive.filter(i=>noteType(i.n)),[alive])
  useEffect(()=>{
    // Load the editor after the canvas has painted. Building heavy indexes
    // from imported rich notes is broken into idle slices so typing wins.
    if(!window.requestIdleCallback)return
    let cursor=0
    function index(deadline:IdleDeadline){
      const start=performance.now()
      do{
        if(cursor>=notes.length)return
        const card=notes[cursor++].n.data
        if(card.html.length<200000)contents(card)
      }while(deadline.timeRemaining()>2&&performance.now()-start<5)
      pending=window.requestIdleCallback(index)
    }
    const preload=window.requestIdleCallback(()=>{void loadEditor().catch(()=>{})})
    let pending=window.requestIdleCallback(index)
    return()=>{window.cancelIdleCallback(pending);window.cancelIdleCallback(preload)}
  },[restoreCount])
  const noteOptions=useMemo(()=>notes.map(({n,b})=>({id:n.id,title:n.data.title||'بدون عنوان',board:b.title})),[notes])
  const source=alive.find(({n})=>n.id===editor)
  const editing=source?.n
  const relations=useMemo(()=>editor?connections(editor,notes):[],[editor,notes])
  const chosen=s.boards.find(b=>b.id===target)
  function notify(text:string){toast(text);window.clearTimeout(clock.current);clock.current=window.setTimeout(()=>toast(''),3200)}
  async function persist(space:Space){
    const id=++rev.current
    mark('saving')
    try{await save(space);if(rev.current===id)mark('ok')}
    catch(err){console.error(err);if(rev.current===id)mark('error')}
  }
  // Publish a restore or permanent deletion to the UI only once the note
  // and its history are durable. Preserve alarms that ring during the write.
  async function commitWorkspace(transform:(value:Space)=>Space,write:(state:Space)=>Promise<void>){
    const before=current.current
    const nextState=transform(before)
    const id=++rev.current
    window.clearTimeout(moveSave.current)
    mark('saving')
    try{
      await write(nextState)
    }catch(error){
      if(rev.current===id)await persist(current.current)
      throw error
    }
    const changed=current.current!==before||id!==rev.current
    const after=changed?transform(current.current):nextState
    current.current=after;setState(after)
    last.current='';next.current=[]
    if(changed)void persist(after)
    else mark('ok')
  }
  async function restoreNote(body:RevisionBody){
    if(!editing)throw Error('No note to restore')
    const old=current.current
    const updated=Date.now()
    const previous=snapshot(editing.data)
    const transform=(space:Space)=>({...space,boards:space.boards.map(b=>
      b.id!==source?.b.id?b:{...b,nodes:b.nodes.map(n=>n.id!==editor?n:{...n,data:{...n.data,...snapshot(body),updated}})}
    )})
    await commitWorkspace(transform,space=>saveRestoredNote(space,editor,previous))
    prev.current=[...prev.current.slice(-39),{boards:old.boards,active:old.active}]
    setInitialFind(undefined);reopen(x=>x+1)
    notify('تمت الاستعادة. النسخة السابقة متاحة في السجلّ.')
  }
  function apply(patch:Partial<Space>,group?:string){
    const old=current.current
    if(patch.boards&&group!=='silent'){
      if(!group||last.current!==group){
        prev.current=[...prev.current.slice(-39),{boards:old.boards,active:old.active}]
        next.current=[]
      }
      last.current=group||''
    }
    const space={...old,...patch}
    current.current=space;setState(space)
    if(group==='silent')return
    // Don't serialize full-size pictures for every pointer movement.
    window.clearTimeout(moveSave.current)
    if(group?.startsWith('move-')&&patch.boards?.some(b=>b.nodes.some(n=>n.dragging||n.resizing))){
      moveSave.current=window.setTimeout(()=>void persist(current.current),180)
    }else void persist(space)
  }
  function history(back=true){
    const source=back?prev:next,dest=back?next:prev,snap=source.current.pop()
    if(!snap)return
    const old=current.current
    dest.current.push({boards:old.boards,active:old.active,fit:snap.fit})
    last.current=''
    apply({boards:snap.boards,active:snap.active},'silent');void persist(current.current)
    if(snap.fit)requestView({board:snap.active})
  }
  function updateMap(id:string,fn:(b:Board)=>Board,group?:string){
    apply({boards:current.current.boards.map(b=>b.id===id?fn(b):b)},group)
  }
  function updateCard(id:string,patch:Partial<Card>,group?:string){
    const b=current.current.boards.find(b=>b.nodes.some(n=>n.id===id))
    if(b)updateMap(b.id,b=>({...b,nodes:b.nodes.map(n=>n.id===id?{...n,data:{...n.data,...patch,updated:Date.now()}}:n)}),group)
  }
  function navigate(t:Tab){
    setTab(t);menu(false);show(undefined);mobile(false);edit('');toggleFocus(false);search('');filterBoard('');trace([])
  }
  function go(id:string,nodeId?:string){
    if(id!==current.current.active)apply({active:id})
    navigate('map')
    requestView(nodeId?{board:id,node:nodeId}:undefined)
  }
  function arrangeBoard(board:Board){
    updateMap(board.id,()=>board)
    const undo=prev.current.at(-1)
    if(undo)undo.fit=true
    requestView({board:board.id})
    close()
    notify('تم ترتيب البطاقات. للتراجع اضغط Ctrl Z.')
  }
  function open(id:string,find?:string){
    const item=listing(current.current).find(i=>i.n.id===id&&!i.n.data.removed&&!i.b.removed)
    if(!item){notify('الملاحظة غير متاحة. راجع سلة المحذوفات.');return}
    if(editor&&editor!==id)trace(t=>[...t.slice(-29),editor])
    else if(!editor)trace([])
    show(undefined);setInitialFind(find);edit(id);last.current=''
  }
  function addNote(){
    if(map.current){map.current.newNote();return}
    navigate('map');requestAnimationFrame(()=>map.current?.newNote())
  }
  function createLinkedNote(id:string,title:string){
    const boards=current.current.boards
    const parent=boards.find(b=>b.nodes.some(n=>n.id===editor))
    if(!parent)return
    const changed=putCard(boards,parent,{title,color:'#eee9ff'},id)
    apply({boards:changed.boards},'edit-'+editor)
    notify('أُضيفت الملاحظة المرتبطة إلى '+parent.title)
  }
  function alarm(title:string,time=Date.now()+3600000,noteId?:string){
    show(undefined);alarmRequest({title,time,noteId})
  }
  function editAlarm(a:Alarm){
    show(undefined)
    alarmRequest({title:a.title,time:Date.now(),existing:a})
  }
  function editEvent(e:CalendarEvent){
    show(undefined)
    schedule(e)
  }
  function addEvent(date:string,noteId='',title='',time?:string){
    const event=makeEvent(asDate(date),current.current.calendar)
    if(time){
      event.start=time
      event.end=timeKey(Math.min(1439,minutes(time)+30))
    }
    editEvent({...event,title,noteId})
  }
  function startFocus(id:string){
    show(undefined);menu(false);mobile(false);setFocusing({id})
  }
  function capture(options:Quick={}){
    draft(options);popup('quick')
  }
  function journal(key:string,task=''){
    const before=current.current.boards
    const result=writeJournal(current.current,key,task)
    if(result.boards!==before)apply({boards:result.boards})
    if(!task)open(result.id)
    else {setDay(key);navigate('today');notify('أُضيفت المهمة إلى دفتر اليوم')}
  }
  function addQuick(input:Capture,destination:string){
    const {kind,title,time,day:date}=input
    if(kind==='event'){addEvent(date,destination,title,time);return}
    if(kind==='alarm'){alarm(title,+new Date(date+'T'+time+':00'),destination);return}
    if(kind==='task'){journal(date,title);return}
    const b=maps.find(m=>m.id===destination)||active
    const [first,...rest]=title.split(/\r?\n/)
    if(first.length>92)rest.unshift(first.slice(92))
    const result=putCard(current.current.boards,b,{title:first.slice(0,92),html:rest.map(line=>'<p>'+escapeText(line)+'</p>').join('')})
    apply({boards:result.boards})
    go(result.boardId,result.id)
    notify('أُضيفت الملاحظة إلى '+b.title)
  }
  function toggleTask(task:Task,done:boolean){
    const id=task.source.n.id
    const card=current.current.boards.find(b=>b.id===task.source.b.id)?.nodes.find(n=>n.id===id)?.data
    const html=card&&setTask(card,task,done)
    if(html)updateCard(id,{html})
    else notify('تغيّرت القائمة. افتح الملاحظة الأصلية لمراجعتها.')
  }
  function tour(){
    if(!notes.some(i=>i.b===active)){close();notify('أضف ملاحظة أو صورة إلى الخريطة أولًا');return}
    popup('tour')
  }
  function command(id:Command){
    if(id==='theme'){appearance.choose(appearance.active==='dark'?'light':'dark');close();return}
    if(id==='newMap'){popup('create');return}
    if(id==='settings'){popup('settings');return}
    if(id==='focus'){startFocus('');return}
    if(id==='journal'){journal(today);return}
    if(id==='tour'){tour();return}
    if(id==='arrange'){navigate('map');popup('arrange');return}
    if(id==='task'||id==='note'||id==='event'||id==='alarm'){capture({kind:id});return}
    if(id==='today')setDay(today)
    navigate(id)
  }
  function popup(name:Dialog,id=''){
    menu(false);mobile(false);targetId(id);show(name)
  }
  function close(){show(undefined);pendingImport(undefined)}
  function removeBoard(b:Board){
    const bs=current.current.boards.map(item=>item.id===b.id?{...item,removed:Date.now()}:item)
    if(!bs.some(x=>!x.removed))bs.push(board('خريطتي','layers'))
    apply({boards:bs,active:b.id===active.id?bs.find(x=>!x.removed)!.id:active.id})
    close();notify('نُقلت الخريطة إلى سلة المحذوفات')
  }
  async function purge(id:string){
    const ids=new Set([id,...(s.boards.find(b=>b.id===id)?.nodes.map(n=>n.id)||[])])
    try{
      await commitWorkspace(space=>({...space,
        boards:space.boards.filter(b=>b.id!==id).map(b=>({...b,nodes:b.nodes.filter(n=>n.id!==id),edges:b.edges.filter(e=>e.source!==id&&e.target!==id)})),
        calendar:{...space.calendar,events:space.calendar.events.map(e=>ids.has(e.noteId)?{...e,noteId:''}:e)},
        alarms:space.alarms.map(a=>a.noteId&&ids.has(a.noteId)?{...a,noteId:undefined}:a)
      }),space=>forgetVersions(ids,space))
      prev.current=[];close()
    }catch{close();notify('تعذّر الحذف. المحتوى ما زال في السلة.')}
  }
  function backup(){
    const blob=new Blob([JSON.stringify(current.current)],{type:'application/json'})
    const url=URL.createObjectURL(blob)
    download(url,'Nasaq-'+new Date().toISOString().slice(0,10)+'.json')
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  async function restore(input:File){
    try{pendingImport(parseBackup(await input.text()));show('import')}
    catch{close();notify('ملف غير صالح. اختر نسخة احتياطية من نسق.')}
  }
  useEffect(()=>{window.nasaq?.tray(s.tray)},[s.tray])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(document.querySelector('dialog[open],.ne-overlay'))return
      if(e.key==='Escape'){mobile(false);menu(false)}
      if(!hotkey(e))return
      if(e.code==='KeyK'){e.preventDefault();popup('search');return}
      if(e.code==='KeyJ'){e.preventDefault();capture(tab==='today'?{day}:{});return}
      if((e.target as Element).closest('input,textarea,select,[contenteditable]'))return
      if(e.code==='KeyN'){e.preventDefault();addNote()}
      if(e.code==='KeyS'){e.preventDefault();void persist(current.current)}
      if(tab==='map'&&(e.code==='KeyZ'||e.code==='KeyY')){e.preventDefault();history(e.code==='KeyZ'&&!e.shiftKey)}
    }
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
  })
  const nav=(t:Tab)=>{
    const Icon=icons[t]
    return <button key={t} aria-current={t===tab?'page':undefined} className={'side-item '+(t===tab?'current':'')} onClick={()=>navigate(t)} title={tabs[t]}>
      <Icon/><span>{tabs[t]}</span>{t==='notes'&&<small>{notes.length}</small>}{t==='alarms'&&s.alarms.some(a=>a.enabled)&&<small>{s.alarms.filter(a=>a.enabled).length}</small>}
    </button>
  }
  const matches=({n,b}:Item)=>!query.trim()||fold(n.data.title+' '+b.title+' '+contents(n.data).text).includes(fold(query.trim()))
  const list=!['notes','favorites','trash'].includes(tab)?[]:(tab==='trash'?cards.filter(i=>i.n.data.removed&&!i.b.removed):tab==='favorites'?notes.filter(i=>i.n.data.favorite):notes).filter(matches).filter(i=>!filter||i.b.id===filter).sort((a,b)=>order==='alpha'?a.n.data.title.localeCompare(b.n.data.title,'ar'):order==='old'?a.n.data.updated-b.n.data.updated:b.n.data.updated-a.n.data.updated)
  const boardList=s.boards.filter(b=>tab==='trash'?b.removed:tab==='favorites'&&b.favorite&&!b.removed).filter(b=>!query||fold(b.title).includes(fold(query)))
  const accent=useMemo(()=>accentShade(s.accent),[s.accent])
  const theme={'--accent':accent} as CSSProperties
  return <div className={'app'+(collapsed?' collapsed':'')+(drawer?' drawer-open':'')+(focus?' focused':'')} style={theme} data-theme={appearance.active}>
    {drawer&&<button className="scrim" aria-label="إغلاق القائمة" onClick={()=>mobile(false)}/>}
    <aside className="sidebar">
      <div className="brand"><img src="./brand.svg" alt=""/><strong>نَسَق</strong>
        <Btn title="طي القائمة" className="collapse-btn" onClick={()=>collapse(true)}><PanelRight/></Btn>
        <Btn title="إغلاق القائمة" className="drawer-btn" onClick={()=>mobile(false)}><X/></Btn></div>
      <div className="side-scroll">
        <button className="searchbox" onClick={()=>popup('search')}><Search/>بحث<kbd dir="ltr">Ctrl K</kbd></button>
        <nav>{nav('map')}{nav('today')}{nav('notes')}{nav('calendar')}{nav('alarms')}{nav('favorites')}</nav>
        <div className="divider"/>
        <div className="section-title">خرائطي<Btn title="خريطة جديدة" onClick={()=>popup('create')}><Plus/></Btn></div>
        {maps.map(b=><div className={'map-item '+(b.id===active.id&&tab==='map'?'chosen':'')} key={b.id}>
          <button className="side-item" onClick={()=>go(b.id)}><BoardIcon icon={b.icon}/><span>{b.title}</span></button>
          <Btn title={'تعديل '+b.title} onClick={()=>popup('rename',b.id)}><Ellipsis/></Btn>
        </div>)}
      </div>
      <div className="side-bottom">
        {updateAvailable&&<button className="side-item update-available" onClick={()=>popup('update')}><ArrowDownToLine/>{release.state.phase==='ready'?'التحديث جاهز للتثبيت':'تحديث جديد'}<small dir="ltr">v{release.state.version}</small></button>}
        {nav('trash')}
        <button className="side-item" onClick={()=>popup('settings')}><Settings2/><span>الإعدادات</span></button>
        <div className="divider"/>
        <button className="local" title="التخزين والنسخ الاحتياطي" onClick={()=>popup('data')}><span className="local-mark"><HardDrive/></span><span>{window.nasaq?.preview?'مساحة التجربة':'مساحتي الشخصية'}<small>{status==='error'?'تعذّر الحفظ':window.nasaq?.preview?'منفصلة عن بياناتك':'محفوظة على هذا الجهاز'}</small></span><ChevronLeft/></button>
      </div>
    </aside>
    <main className="workspace">
      <header className="app-header">
        <Btn className="drawer-btn" title="القائمة" onClick={()=>mobile(true)}><Menu/></Btn>
        {collapsed&&<Btn className="collapse-btn" title="إظهار القائمة" onClick={()=>collapse(false)}><PanelRight/></Btn>}
        {tab==='map'?<>
          <span className="crumb"><Workflow/> خرائطي <ChevronLeft/></span>
          <button className="board-title" title="تعديل اسم الخريطة" onClick={()=>popup('rename',active.id)}>{active.title}</button>
          <Btn title={active.favorite?'إزالة الخريطة من المفضلة':'إضافة الخريطة للمفضلة'} onClick={()=>updateMap(active.id,b=>({...b,favorite:!b.favorite}))}>
            <Star className={active.favorite?'starred':''}/></Btn>
        </>:<h1>{tabs[tab]}</h1>}
        <div className="grow"/>
        {tab==='map'&&notes.some(i=>i.b===active)&&<button className="ns-present" title="جولة الخريطة" aria-label="جولة الخريطة" onClick={tour}><MonitorPlay size={18}/><span>جولة</span></button>}
        <FocusDesk key={restoreCount} editorSlot={editorSlot} notes={notes} request={focusing} handled={()=>setFocusing(undefined)} open={open} notify={notify} ringing={s.alarms.some(a=>!!a.ringingAt)}/>
        <Btn title="إضافة سريعة (Ctrl J)" className="ns-quick" onClick={()=>capture(tab==='today'?{day}:{})}><Zap/></Btn>
        <button className={'save-mark '+status} onClick={()=>void persist(current.current)} title="حفظ الآن (Ctrl S)">{status==='error'?<CloudAlert/>:status==='saving'?<Save/>:<CloudCheck/>}<span>{status==='error'?'فشل الحفظ':status==='saving'?'جارٍ الحفظ':'تم الحفظ'}</span></button>
        <Btn title={appearance.active==='dark'?'الوضع الفاتح':'الوضع الداكن'} className="theme-toggle" onClick={()=>appearance.choose(appearance.active==='dark'?'light':'dark')}>{appearance.active==='dark'?<Sun/>:<Moon/>}</Btn>
        <Btn title="المزيد" className="more-btn" onClick={()=>menu(!more)}><Ellipsis/></Btn>
        {['map','notes','favorites'].includes(tab)&&<button className="primary new-note" aria-label="ملاحظة جديدة" onClick={addNote}><Plus/><span>ملاحظة جديدة</span></button>}
        {more&&<>
          <button className="menu-close" aria-label="إغلاق" onClick={()=>menu(false)}/>
          <div className="floating main-menu">
            {tab==='map'&&<>
              <button onClick={()=>popup('rename',active.id)}><PenLine/>تعديل الخريطة</button>
              <button onClick={()=>{menu(false);void map.current?.exportPNG().catch(()=>notify('تعذّر تصدير الصورة'))}}><ImageDown/>تصدير الخريطة كصورة</button>
            </>}
            <button onClick={()=>{menu(false);backup()}}><Download/>نسخة احتياطية</button>
            {window.nasaq?.updates&&<button onClick={()=>popup('update')}><ArrowDownToLine/>تحديثات نسق</button>}
            <button onClick={()=>popup('help')}><HelpCircle/>دليل الاستخدام</button>
            {tab==='map'&&<button className="danger" onClick={()=>popup('delete',active.id)}><Trash2/>حذف الخريطة</button>}
          </div></>}
      </header>
      {status==='error'&&<div className="warning">لم تُحفظ آخر التغييرات. <button onClick={backup}>نزّل نسخة احتياطية</button></div>}
      {tab==='map'&&<NoteMap key={active.id+restoreCount} board={active} change={(fn,g)=>updateMap(active.id,fn,g)} ref={map} open={open} alarm={alarm}
        viewRequest={viewRequest?.board===active.id?viewRequest:undefined} consumed={()=>requestView(undefined)} arrange={()=>popup('arrange')}
        notify={notify} help={()=>popup('help')} full={focus} toggleFull={()=>toggleFocus(!focus)} undo={()=>history()} redo={()=>history(false)} canUndo={!!prev.current.length} canRedo={!!next.current.length}/>}
      {tab==='today'&&<Today space={s} notes={notes} open={open} capture={capture} day={day} setDay={setDay} journal={()=>journal(day)}
        event={addEvent} editEvent={editEvent} editAlarm={editAlarm} toggle={toggleTask} focus={startFocus}/>}
      {tab==='calendar'&&<Calendar value={s.calendar} onChange={calendar=>apply({calendar})} notes={noteOptions} openNote={open} addAlarm={alarm}/>}
      {scheduled&&<Schedule event={scheduled} value={s.calendar} onChange={calendar=>apply({calendar})} notes={noteOptions} openNote={open} addAlarm={alarm} close={()=>schedule(undefined)}/>}
      <Alarms notes={noteOptions} openNote={open} value={s.alarms} onChange={alarms=>apply({alarms})} visible={tab==='alarms'} request={request} onRequestHandled={()=>alarmRequest(null)}/>
      {['trash','notes','favorites'].includes(tab)&&<section className="library">
        <div className="library-filters"><label className="filter-input"><Search/><input type="search" placeholder="ابحث في الملاحظات..." value={query} onChange={e=>search(e.target.value)}/></label>
          <div className="grow"/>
          <select aria-label="ترتيب الملاحظات" value={order} onChange={e=>sortBy(e.target.value)}><option value="recent">الأحدث أولًا</option><option value="old">الأقدم أولًا</option><option value="alpha">حسب الاسم</option></select>
          {tab==='notes'&&<select value={filter} aria-label="تصفية حسب الخريطة" onChange={e=>filterBoard(e.target.value)}><option value="">كل الخرائط</option>{maps.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>}
          <div className="view-switch">{[false,true].map(v=><Btn key={String(v)} title={v?'عرض القائمة':'عرض البطاقات'} aria-pressed={v===compact} onClick={()=>{compactMode(v);localStorage.setItem('library-view',v?'rows':'grid')}}>{v?<Rows3/>:<LayoutGrid/>}</Btn>)}</div>
        </div>
        <div className={'library-grid'+(compact?' list-mode':'')}>
          {boardList.map(b=><div key={b.id} className="board-row">
            <BoardIcon icon={b.icon}/><button disabled={tab==='trash'} onClick={()=>go(b.id)}>{b.title}</button>
            {tab==='trash'?<><Btn title="استعادة الخريطة" onClick={()=>updateMap(b.id,o=>({...o,removed:undefined}))}><ArchiveRestore/></Btn><Btn title="حذف نهائي" onClick={()=>popup('remove',b.id)}><Trash2/></Btn></>:<Btn title="إزالة من المفضلة" onClick={()=>updateMap(b.id,o=>({...o,favorite:false}))}><Star className="starred"/></Btn>}
          </div>)}
          {list.map(({n,b})=><article key={n.id} className="library-item" style={{background:n.data.color}}>
            <button className="library-body" onClick={()=>tab==='trash'?updateCard(n.id,{removed:undefined}):open(n.id)}>
              {n.data.cover&&<img src={n.data.cover} alt=""/>}
              <h3>{n.data.title||(!noteType(n)?'عنصر من الخريطة':'بدون عنوان')}</h3>
              <p>{contents(n.data).text}</p>
              <time dateTime={new Date(n.data.updated).toISOString()}>{new Date(n.data.updated).toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'short',year:'numeric'})}</time>
            </button>
            <footer><BoardIcon icon={b.icon}/><span>{b.title}</span>
              {tab==='trash'?<><Btn title="استعادة" onClick={()=>updateCard(n.id,{removed:undefined})}><ArchiveRestore/></Btn><Btn title="حذف نهائي" onClick={()=>popup('remove',n.id)}><Trash2/></Btn></>:<>
                <Btn title="عرض على الخريطة" onClick={()=>go(b.id,n.id)}><ArrowUpLeft/></Btn>
                <Btn title="المفضلة" onClick={()=>updateCard(n.id,{favorite:!n.data.favorite})}><Star className={n.data.favorite?'starred':''}/></Btn>
                <Btn title="حذف" onClick={()=>updateCard(n.id,{removed:Date.now()})}><Trash2/></Btn></>}
            </footer>
          </article>)}
        </div>
        {!list.length&&!boardList.length&&<div className="blank"><FolderOpen/><h3>{query?'لم نجد أي نتائج':tab==='trash'?'سلة المحذوفات فارغة':tab==='favorites'?'أضف خرائط أو ملاحظات باستخدام النجمة':'لا توجد ملاحظات هنا'}</h3></div>}
      </section>}
    </main>
    {dialog==='search'&&<Launcher space={s} notes={notes} close={close} open={open} go={go} command={command} editEvent={editEvent} editAlarm={editAlarm}/>}
    {dialog==='quick'&&<CaptureBox space={s} notes={notes} initial={quick} close={close} save={addQuick}/>}
    {dialog==='tour'&&<Tour board={active} start={active.nodes.find(n=>n.selected&&!n.data.removed)?.id} close={close} open={open}/>}
    {dialog==='arrange'&&<ArrangeDialog board={active} close={close} apply={arrangeBoard}/>}
    {(dialog==='create'||dialog==='rename')&&<BoardDialog b={chosen} close={close} remove={()=>popup('delete',target)} done={(title,icon,layout)=>{
      if(chosen){updateMap(chosen.id,b=>({...b,title,icon}));close()}
      else{const b=createBoard(title,icon,layout);apply({boards:[...s.boards,b],active:b.id});navigate('map')}
    }}/>}
    {dialog==='delete'&&chosen&&<Confirm title={'حذف خريطة «'+chosen.title+'»؟'} text="يمكنك استعادتها بكل عناصرها من سلة المحذوفات." action="نقل إلى السلة" close={close} ok={()=>removeBoard(chosen)}/>}
    {dialog==='remove'&&<Confirm title="حذف نهائي؟" text="سيُحذف العنصر وسجل نسخه نهائيًا. ستبقى المواعيد والمنبّهات من دون روابطها إليه." action="حذف نهائي" close={close} ok={()=>purge(target)}/>}
    {(dialog==='settings'||dialog==='update'||dialog==='data')&&<Preferences initial={dialog==='settings'?'view':dialog}
      appearance={appearance} release={release} space={s} apply={apply} close={close} backup={backup}
      quit={()=>popup('quit')} restore={()=>file.current?.click()} beforeInstall={async()=>{await save(current.current)}}/>}
    <input type="file" accept=".json" ref={file} hidden onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value=''}}/>
    {dialog==='import'&&pending&&<Confirm title="استعادة النسخة الاحتياطية؟" text={'سيحل محتوى الملف محل بياناتك الحالية، بما فيها المنبّهات، وسيُمسح سجل النسخ المحلي وجلسة التركيز. عدد الخرائط في الملف '+pending.boards.length+'.'} action="استبدال البيانات" close={close} ok={async()=>{
      try{
        await commitWorkspace(()=>pending,space=>forgetVersions('all',space))
        for(const b of pending.boards)localStorage.removeItem('vp-'+b.id)
        localStorage.removeItem('nasaq-active-focus-v1')
        prev.current=[]; next.current=[]; last.current=''
        plan('');schedule(undefined);alarmRequest(null);setFocusing(undefined)
        restored(x=>x+1);close();navigate('map');notify('تمت استعادة النسخة الاحتياطية')
      }catch{notify('تعذّرت استعادة البيانات');close()}
    }}/>}
    {dialog==='quit'&&<Confirm title="إنهاء نسق؟" text="ستتوقف المنبّهات حتى تفتح البرنامج من جديد." close={close} action="إنهاء" ok={async()=>{try{await save(current.current);window.nasaq?.quit()}catch{mark('error');close()}}}/>}
    {dialog==='help'&&<Help close={close}/>}
    {editing&&source&&(editing.data.kind==='note'?<Suspense fallback={<div className="busy">جارٍ فتح الملاحظة…</div>}>
      <Editor key={editor+':'+editorGeneration} restore={restoreNote} initialFind={initialFind} note={{...editing.data,id:editor}} notes={noteOptions} openNote={open} addAlarm={title=>alarm(title,undefined,editor)}
        createLink={createLinkedNote} timerSlot={setEditorSlot}
        count={relations.length+s.calendar.events.filter(e=>e.noteId===editor).length+s.alarms.filter(a=>a.noteId===editor).length}
        back={trail.length?()=>{setInitialFind(undefined);edit(trail[trail.length-1]);trace(trail.slice(0,-1));last.current=''}:undefined}
        side={<Connections source={source} items={relations} space={s} open={open} map={()=>go(source.b.id,editor)} focus={()=>startFocus(editor)}
          addEvent={()=>addEvent(editing.data.journalDay||today,editor,editing.data.title)} event={editEvent} alarm={editAlarm}/>}
        onClose={()=>{edit('');trace([])}} onChange={patch=>updateCard(editor,patch,'edit-'+editor)}/>
    </Suspense>:<Properties initial={editing.data} save={d=>updateCard(editor,d)} close={()=>edit('')}/>)}
    {snack&&<div role="status" className="toast">{snack}</div>}
  </div>
}
function Confirm({title,text,action,ok,close}:{title:string,text:string,action:string,ok:()=>void,close:()=>void}){
  return <Modal title={title} close={close}><div className="fields"><p>{text}</p><div className="modal-actions"><button className="secondary" onClick={close}>إلغاء</button><button className="primary destructive" onClick={ok}>{action}</button></div></div></Modal>
}
function BoardDialog({b,done,close,remove}:{b?:Board,done:(title:string,icon:string,layout:Layout)=>void,close:()=>void,remove:()=>void}){
  const [title,set]=useState(b?.title||''),[icon,choose]=useState(b?.icon||'layers')
  const [layout,template]=useState<Layout>('blank')
  return <Modal wide={!b} title={b?'تعديل الخريطة':'خريطة جديدة'} close={close}><form className="fields" onSubmit={e=>{e.preventDefault();if(title.trim())done(title.trim(),icon,layout)}}>
    <label>اسم الخريطة<input type="text" maxLength={70} required autoFocus placeholder="اسم الخريطة" value={title} onChange={e=>set(e.target.value)}/></label>
    {!b&&<fieldset><legend>ابدأ بقالب</legend><div className="templates">
      {choices.map(([id,label,name])=><button key={id} type="button" aria-pressed={layout===id} onClick={()=>{
        if(!title.trim()||choices.some(([,t])=>t===title))set(id==='blank'?'':label)
        template(id);choose(name)
      }}>
        <div className={'template-art art-'+id}><BoardIcon icon={name}/>{id!=='blank'&&<><i/><i/><i/><i/></>}</div>
        <span>{label}</span>
      </button>)}
    </div></fieldset>}
    <fieldset><legend>رمز الخريطة</legend><div className="symbols">{boardIcons.map(i=><button type="button" aria-label={i} key={i} className={i===icon?'active':''} onClick={()=>choose(i)}><BoardIcon icon={i}/></button>)}</div></fieldset>
    <div className="modal-actions"><button className="primary" type="submit" disabled={!title.trim()}><Check/>{b?'حفظ':'إنشاء الخريطة'}</button>{b&&<Btn title="حذف الخريطة" className="danger" onClick={remove}><Trash2/></Btn>}</div>
  </form></Modal>
}
function Help({close}:{close:()=>void}){
  return <Modal title="استخدام نسق" close={close}><div className="fields guide">
    <p><MousePointer2/>اسحب المساحة الفارغة للتنقل، وحرّك عجلة الماوس للتكبير والتصغير. انقر مرتين لإضافة ملاحظة أو لتعديل عنصر.</p>
    <p><Workflow/>اسحب من نقطة على الحافة إلى عنصر آخر لربطهما، أو استخدم أداة الربط وانقر على العنصرين. انقر على الوصلة لتعديلها.</p>
    <p><Palette/>حدّد كلمة في المحرّر لتلوينها أو ربطها بملاحظة أخرى. اسحب صورة إلى الخريطة أو الصقها مباشرة.</p>
    <p><PenLine/>ابدأ السطر بعلامة / لإدراج قائمة أو صورة. اكتب <bdi dir="ltr">[[</bdi> ثم اسم ملاحظة لربطها أو إنشائها. افتح السجلّ أسفل الملاحظة لمراجعة نسخة أقدم.</p>
    <p><CalendarCheck/>في «يومي» اختر تاريخًا لتجميع مواعيده ومهام دفتره. جرّب «فكّرني بكرة الساعة خمسة ونص مساءً أراجع الحجز» في الإضافة السريعة.</p>
    <p><MonitorPlay/>اختر «جولة» لعرض بطاقات الخريطة. انتقل بالسهمين أو اضغط F لإخفاء الفهرس. استخدم زر ترتيب الخريطة أسفلها لمعاينة توزيع البطاقات.</p>
    <p><Keyboard/>اسحب مع الضغط على Shift لتحديد عدة عناصر، ثم رتّبها أو ثبّت مواضعها. انسخ التحديد والصقه في أي خريطة. داخل المحرّر استخدم Ctrl+F للبحث وF8 للتركيز.</p>
    <div className="keys">{[['N','ملاحظة'],['H','تحريك'],['P','رسم'],['V','تحديد'],['F','ملاءمة'],['Ctrl K','البحث والأوامر'],['Ctrl J','إضافة سريعة'],['Ctrl Z','تراجع'],['Ctrl D','تكرار'],['M','تحديد مجموعة'],['Ctrl A','تحديد الكل'],['Ctrl C','نسخ'],['Ctrl V','لصق']].map(([k,t])=><span key={k}><kbd dir="ltr">{k}</kbd>{t}</span>)}</div>
  </div></Modal>
}
