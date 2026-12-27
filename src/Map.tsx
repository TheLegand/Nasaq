import {t,dir} from './i18n.ts'
import {useEffect,useImperativeHandle,useRef,useState,type Ref,type PointerEvent} from 'react'
import {ReactFlow,ReactFlowProvider,useReactFlow,useStore,useViewport,applyNodeChanges,applyEdgeChanges,Background,BackgroundVariant,ConnectionMode,MiniMap,getViewportForBounds,SelectionMode,type XYPosition,type Connection,type Viewport} from '@xyflow/react'
import {MousePointer2,Hand,StickyNote,Type,Shapes as ShapesIcon,ImagePlus,Pencil,Spline,Maximize,Minus,Plus,Scan,Map as MapIcon,Grid2X2,ChevronDown,Check,X,Minimize,Undo2,Redo2,HelpCircle} from 'lucide-react'
import {AlignCenterHorizontal,AlignCenterVertical,AlignEndHorizontal,AlignEndVertical,AlignStartHorizontal,AlignStartVertical,AlignHorizontalSpaceBetween,AlignVerticalSpaceBetween,BringToFront,SendToBack,LockKeyhole,LockKeyholeOpen,SquareDashedMousePointer,AlarmClockPlus,Copy,Link2,Palette,PenLine,Star,Trash2,Layers,AlignHorizontalJustifyCenter} from 'lucide-react'
import {type Board,type Tile,type Wire,type Card,tile,uid,palette} from './model'
import {nodeTypes,edgeTypes,Tools,type Action} from './Tiles'
import {Properties,Shapes,EdgePropsDialog} from './Properties'
import {Btn,Swatches} from './ui'
import {imageData,download} from './images'
import {Network} from 'lucide-react'
import '@xyflow/react/dist/style.css'
import './map.css'

type Mode='select'|'box'|'hand'|'link'|'draw'
export type MapAPI={newNote:()=>void,exportPNG:()=>Promise<void>}
type Props={
  viewRequest?:{node?:string},consumed:()=>void,arrange:()=>void,
  ref:Ref<MapAPI>, board:Board, change:(fn:(b:Board)=>Board,group?:string)=>void,
  open:(id:string)=>void, alarm:(title:string,time?:number,noteId?:string)=>void, notify:(s:string)=>void,
  help:()=>void,full:boolean,toggleFull:()=>void,undo:()=>void,redo:()=>void,canUndo:boolean,canRedo:boolean
}

type Axis='x'|'y'
type Align='start'|'center'|'end'|'even'
type Selection={nodes:Tile[],edges:Wire[]}
// Only the opaque key goes to the OS clipboard, never an image or a whole note.
const selectionMime='application/x-nasaq-selection'
let clipboard:{selection:Selection,key:string}|undefined

function getSelection(nodes:Tile[],edges:Wire[]):Selection{
  const selected=nodes.filter(n=>n.selected)
  const ids=new Set(selected.map(n=>n.id))
  return {nodes:selected,edges:edges.filter(e=>ids.has(e.source)&&ids.has(e.target))}
}

function layout(items:Tile[],axis:Axis,align:Align){
  const length=(n:Tile)=>axis==='x'?n.width!:n.height!
  const sorted=[...items].sort((a,b)=>a.position[axis]-b.position[axis])
  const start=sorted[0].position[axis]
  const end=Math.max(...sorted.map(n=>n.position[axis]+length(n)))
  const gap=Math.max(0,(end-start-sorted.reduce((sum,n)=>sum+length(n),0))/(sorted.length-1))
  const coords=new Map<string,number>()
  let cursor=start
  for(const n of sorted){
    const size=length(n)
    const pos=align==='even'?cursor:align==='center'?(start+end-size)/2:align==='end'?end-size:start
    coords.set(n.id,pos)
    cursor+=size+gap
  }
  return coords
}

type SelectionToolsProps={
  items:Tile[]
  act:(id:string,action:Action)=>void
  align:(axis:Axis,align:Align)=>void
  stack:(front:boolean)=>void
  lock:(locked:boolean)=>void
  duplicate:()=>void
  remove:()=>void
  clear:()=>void
}
function SelectionTools({items,act,align,stack,lock,duplicate,remove,clear}:SelectionToolsProps){
  const {x,y,zoom}=useViewport()
  const width=useStore(s=>s.width),height=useStore(s=>s.height)
  const selecting=useStore(s=>s.userSelectionActive)
  const [menu,set]=useState<'layout'|'layer'|null>(null)
  const box=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!menu)return
    const close=(e:Event)=>{if(!box.current?.contains(e.target as Node))set(null)}
    document.addEventListener('pointerdown',close)
    return ()=>document.removeEventListener('pointerdown',close)
  },[menu])
  if(!items.length||selecting||items.some(n=>n.dragging||n.resizing))return null
  const group=items.length>1
  const {id,data}=items[0]
  const locked=items.every(n=>n.data.locked)
  const fixed=items.some(n=>n.data.locked)
  const left=x+zoom*Math.min(...items.map(n=>n.position.x))
  const right=x+zoom*Math.max(...items.map(n=>n.position.x+n.width!))
  const top=y+zoom*Math.min(...items.map(n=>n.position.y))
  const bottom=y+zoom*Math.max(...items.map(n=>n.position.y+n.height!))
  if(right<0||bottom<0||left>width||top>height)return null
  const half=Math.min(166,width/2)
  const toolbarMin=window.matchMedia('(max-width:900px), (max-height:660px)').matches?75:88
  const dock=width>890&&top-58<toolbarMin&&bottom+125>=height
  const tx=dock?width/2:Math.max(half,Math.min(width-half,(left+right)/2))
  const ty=dock?height-70:top-58>=toolbarMin?top-58:bottom+125<height?bottom+14:toolbarMin
  const anchor=(name:typeof menu)=>set(prev=>prev===name?null:name)
  const alignments=[
    ['x','start',t('محاذاة إلى اليسار','Align left'),AlignStartVertical],
    ['x','center',t('توسيط أفقي','Center horizontally'),AlignCenterVertical],
    ['x','end',t('محاذاة إلى اليمين','Align right'),AlignEndVertical],
    ['x','even',t('توزيع أفقي بالتساوي','Distribute horizontally'),AlignHorizontalSpaceBetween],
    ['y','start',t('محاذاة إلى الأعلى','Align top'),AlignStartHorizontal],
    ['y','center',t('توسيط رأسي','Center vertically'),AlignCenterHorizontal],
    ['y','end',t('محاذاة إلى الأسفل','Align bottom'),AlignEndHorizontal],
    ['y','even',t('توزيع رأسي بالتساوي','Distribute vertically'),AlignVerticalSpaceBetween],
  ] as const
  return <div ref={box} className={'map-ui bar tile-actions'+(ty>height-220?' opens-above':'')} style={{left:tx,top:ty}} dir={dir} role="toolbar" aria-label={t('أدوات التحديد','Selection tools')}>
    {group?<><span className="selection-count">{items.length}</span>
      <Btn title={fixed?t('ألغِ تثبيت العناصر لمحاذاتها','Unlock items to align them'):t('المحاذاة والتوزيع','Align and distribute')} disabled={fixed} aria-expanded={menu==='layout'} onClick={()=>anchor('layout')}><AlignHorizontalJustifyCenter/></Btn>
    </>:<>
      <Btn title={t('تعديل','Edit')} onClick={()=>act(id,'edit')}><PenLine/></Btn>
      {data.kind==='note'&&<Btn title={t('خصائص البطاقة','Card properties')} onClick={()=>act(id,'style')}><Palette/></Btn>}
      <Btn title={t('ربط بعنصر','Connect to an item')} onClick={()=>act(id,'link')}><Link2/></Btn>
      {(data.kind==='note'||data.kind==='photo')&&<>
        <Btn title={t('المفضلة','Favorites')} onClick={()=>act(id,'favorite')}><Star className={data.favorite?'starred':''}/></Btn>
        <Btn title={t('ضبط منبّه','Set alarm')} onClick={()=>act(id,'alarm')}><AlarmClockPlus/></Btn>
      </>}
    </>}
    <Btn title={t('ترتيب الطبقات','Layer order')} aria-expanded={menu==='layer'} onClick={()=>anchor('layer')}><Layers/></Btn>
    <Btn title={fixed?t('إلغاء تثبيت الموضع والحجم','Unlock position and size'):t('تثبيت الموضع والحجم','Lock position and size')} aria-pressed={locked} onClick={()=>{set(null);lock(!fixed)}}>{fixed?<LockKeyhole/>:<LockKeyholeOpen/>}</Btn>
    <i/>
    <Btn title={t('تكرار','Duplicate')} onClick={duplicate}><Copy/></Btn>
    <Btn title={t('حذف','Delete')} onClick={remove} className="danger"><Trash2/></Btn>
    {group&&<Btn title={t('إلغاء التحديد','Deselect all')} onClick={clear}><X/></Btn>}
    {menu==='layout'&&<div className="floating selection-menu layout-menu" dir="ltr">
      {alignments.map(([axis,how,label,Icon])=><Btn key={label} title={label} disabled={how==='even'&&items.length<3} onClick={()=>{align(axis,how);set(null)}}><Icon/></Btn>)}
    </div>}
    {menu==='layer'&&<div className="floating selection-menu layer-menu">
      <button onClick={()=>{stack(true);set(null)}}><BringToFront/>{t('إحضار للمقدمة','Bring to front')}</button>
      <button onClick={()=>{stack(false);set(null)}}><SendToBack/>{t('إرسال للخلف','Send to back')}</button>
    </div>}
  </div>
}

export default function NoteMap(props:Props){
  return <ReactFlowProvider><Surface {...props}/></ReactFlowProvider>
}

function Surface({ref,board,change,open,alarm,notify,help,full,toggleFull,undo,redo,canUndo,canRedo,viewRequest,consumed,arrange}:Props){
  const flow=useReactFlow<Tile,Wire>()
  const stage=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const imageAt=useRef<XYPosition|undefined>(undefined)
  const [context,setContext]=useState<{at:XYPosition,left:number,top:number}>()
  const [mode,setMode]=useState<Mode>('select')
  const [first,from]=useState<string>()
  const [popover,pop]=useState<'shape'|'paper'|null>(null)
  const [propId,props]=useState('')
  const [draftText,textDraft]=useState<{at?:XYPosition}>()
  const [edgeId,edgeProps]=useState('')
  const [mini,minimap]=useState(false)
  const [zoom,setZoom]=useState(1)
  const [ink,setInk]=useState('#6b5bea')
  const [weight,stroke]=useState(3)
  const [points,draw]=useState<XYPosition[]>([])
  const gesture=useRef('')
  const nodes=board.nodes.filter(n=>!n.data.removed).map(n=>n.data.locked?{...n,draggable:false,className:mode==='hand'?undefined:'nopan'}:n)
  const visible=new Set(nodes.map(n=>n.id))
  const edges=board.edges.filter(e=>visible.has(e.source)&&visible.has(e.target))
  const extraHandles=new Set(board.edges.filter(e=>(e.sourceHandle?.length||0)>1).map(e=>e.source))
  const selection=getSelection(nodes,edges)
  const selected=selection.nodes
  const selecting=mode==='select'||mode==='box'
  const pinned=new Set(nodes.filter(n=>n.data.locked).map(n=>n.id))
  const node=nodes.find(n=>n.id===propId), edge=edges.find(e=>e.id===edgeId)
  const storageKey='vp-'+board.id
  const [initial]=useState<(Viewport&{width?:number,height?:number})|undefined>(()=>{
    try{return JSON.parse(localStorage.getItem(storageKey)||'null')||undefined}catch{return undefined}
  })
  function switchTool(m:Mode='select'){
    if(m!=='select'&&selected.length)selectAll(false)
    setMode(m);from(undefined);pop(null);draw([]);setContext(undefined)
  }
  function selectAll(select:boolean){
    change(b=>({...b,nodes:b.nodes.map(n=>({...n,selected:select&&!n.data.removed})),edges:b.edges.map(e=>({...e,selected:false}))}),'silent')
  }
  function lock(locked:boolean){
    change(b=>({...b,nodes:b.nodes.map(n=>n.selected?{...n,data:{...n.data,locked}}:n)}))
  }
  function stack(front:boolean){
    change(b=>{
      const moved=b.nodes.filter(n=>n.selected)
      const others=b.nodes.filter(n=>!n.selected)
      return {...b,nodes:front?[...others,...moved]:[...moved,...others]}
    })
  }
  function align(axis:Axis,how:Align){
    if(selected.length<2||selected.some(n=>n.data.locked))return
    const coords=layout(selected,axis,how)
    change(b=>({...b,nodes:b.nodes.map(n=>coords.has(n.id)?{...n,position:{...n.position,[axis]:coords.get(n.id)!}}:n)}))
  }
  function duplicate(source:Selection,at?:XYPosition){
    const {nodes:originals,edges:links}=source
    if(!originals.length)return
    const ids=new Map(originals.map(n=>[n.id,uid()]))
    let dx=34,dy=34
    if(at){
      const x0=Math.min(...originals.map(n=>n.position.x)),y0=Math.min(...originals.map(n=>n.position.y))
      const x1=Math.max(...originals.map(n=>n.position.x+n.width!)),y1=Math.max(...originals.map(n=>n.position.y+n.height!))
      dx=at.x-(x0+x1)/2;dy=at.y-(y0+y1)/2
      for(let i=0;i<12&&nodes.some(n=>Math.abs(n.position.x-originals[0].position.x-dx)<4&&Math.abs(n.position.y-originals[0].position.y-dy)<4);i++){
        dx+=34;dy+=34
      }
    }
    const created=originals.map(n=>{
      // Keep links inside the group local to the new copy. External references stay intact.
      const html=n.data.html.replace(/href="#note-([\w-]+)"/g,(href,id)=>ids.has(id)?'href="#note-'+ids.get(id)+'"':href)
      return {...tile(ids.get(n.id)!,n.position.x+dx,n.position.y+dy,n.width!,n.height!,{...n.data,html,journalDay:undefined,updated:Date.now(),locked:false}),selected:true}
    })
    const newLinks=links.map(e=>({...e,id:uid(),source:ids.get(e.source)!,target:ids.get(e.target)!,selected:false}))
    change(b=>({...b,nodes:[...b.nodes.map(n=>n.selected?{...n,selected:false}:n),...created],edges:[...b.edges.map(e=>e.selected?{...e,selected:false}:e),...newLinks]}))
    switchTool()
  }
  function bounds(){
    return stage.current!.getBoundingClientRect()
  }
  function chooseImage(at?:XYPosition){
    imageAt.current=at
    setContext(undefined)
    input.current?.click()
  }
  function addText(at?:XYPosition){
    switchTool()
    textDraft({at})
  }
  function center(){
    const b=bounds()
    return flow.screenToFlowPosition({x:b.left+b.width/2,y:b.top+b.height/2})
  }
  const fitNow=useRef(()=>{})
  fitNow.current=()=>fit(0)
  const [initialized,setInitialized]=useState(false)
  useEffect(()=>{
    const container=stage.current!
    let previous=container.getBoundingClientRect()
    const observer=new ResizeObserver(()=>{
      if(stage.current!==container||!container.isConnected)return
      const next=container.getBoundingClientRect()
      if(!next.width||!next.height)return
      if(next.width!==previous.width||next.height!==previous.height){
        const vp=flow.getViewport()
        if((next.width<700)!==(previous.width<700))fitNow.current()
        else void flow.setViewport({x:vp.x+(next.width-previous.width)/2,y:vp.y+(next.height-previous.height)/2,zoom:vp.zoom})
        previous=next
      }
    })
    observer.observe(container)
    return ()=>observer.disconnect()
  },[flow])
  function fit(duration=260){
    if(!stage.current)return
    if(!nodes.length){void flow.setViewport({x:0,y:0,zoom:1},{duration});return}
    const box=flow.getNodesBounds(nodes),{width,height}=bounds()
    const pad=width<700?20:Math.min(width*.052,74)
    const top=width<700?72:height<670?83:100
    const bottom=width<700?72:height<670?56:76
    const scale=Math.max(.06,Math.min(1.23,(width-2*pad)/box.width,(height-top-bottom)/box.height))
    void flow.setViewport({x:width/2-(box.x+box.width/2)*scale,y:(height+top-bottom)/2-(box.y+box.height/2)*scale,zoom:scale},{duration})
  }
  function focus(id:string){
    const n=nodes.find(n=>n.id===id)
    if(!n||!stage.current)return
    const {width,height}=bounds()
    const zoom=Math.min(1.12,(width-64)/n.width!,(height-162)/n.height!)
    void flow.setCenter(n.position.x+n.width!/2,n.position.y+n.height!/2,{zoom:Math.max(.06,zoom),duration:320})
  }
  // Wait for the new viewport and controlled nodes on cross-board jumps.
  useEffect(()=>{
    if(!viewRequest||!initialized)return
    const frame=requestAnimationFrame(()=>{
      if(viewRequest.node)focus(viewRequest.node)
      else fit()
      consumed()
    })
    return()=>cancelAnimationFrame(frame)
  },[viewRequest,initialized])
  async function exportPNG(){
    if(!nodes.length){notify(t('أضف عناصر إلى الخريطة أولًا','Add items to the map first'));return}
    const {toPng}=await import('html-to-image')
    const box=flow.getNodesBounds(nodes),scale=Math.min(2,5400/Math.max(box.width,box.height))
    const w=Math.ceil(box.width*scale+130),h=Math.ceil(box.height*scale+130)
    const vp=getViewportForBounds(box,w,h,scale,scale,0)
    const viewport=stage.current!.querySelector<HTMLElement>('.react-flow__viewport')!
    const result=await toPng(viewport,{backgroundColor:getComputedStyle(stage.current!).backgroundColor,width:w,height:h,pixelRatio:1,
      style:{width:w+'px',height:h+'px',transform:'translate('+vp.x+'px,'+vp.y+'px) scale('+scale+')'},
      filter:n=>!n.classList||!['react-flow__handle','react-flow__resize-control','tile-actions','note-more','lock-flag','tile-selection-ring','react-flow__nodesselection'].some(c=>n.classList.contains(c))})
    download(result,board.title+'.png')
  }
  useImperativeHandle(ref,()=>({newNote:()=>insert({kind:'note'}),exportPNG}))
  function insert(data:Partial<Card>,w=252,h=176,p?:XYPosition){
    if(!stage.current)return
    const at=p||center()
    let x=at.x-w/2,y=at.y-h/2
    if(!p){
      // Find the nearest open space. Keep explicit drops and drawings exactly where placed.
      const gap=35
      const free=(a:number,b:number)=>!nodes.some(n=>a<n.position.x+n.width!+gap&&a+w+gap>n.position.x&&b<n.position.y+n.height!+gap&&b+h+gap>n.position.y)
      if(!free(x,y)){
        const distance=(a:number,b:number)=>(a-x)**2+(b-y)**2
        const options=nodes.flatMap(({position,width,height})=>{
          const left=position.x-w-gap,right=position.x+width!+gap
          const top=position.y-h-gap,bottom=position.y+height!+gap
          return [[left,y],[right,y],[x,top],[x,bottom],[left,position.y],[right,position.y],[position.x,top],[position.x,bottom]]
        })
        const spot=options.sort(([a,b],[c,d])=>distance(a,b)-distance(c,d)).find(([a,b])=>free(a,b))
        if(spot)[x,y]=spot
      }
      const {width,height}=bounds(),view=flow.getViewport()
      const availableX=Math.max(0,(width/2-40)/view.zoom-w/2)
      const availableY=Math.max(0,(height/2-120)/view.zoom-h/2)
      const dx=x+w/2-at.x,dy=y+h/2-at.y
      if(Math.abs(dx)>availableX||Math.abs(dy)>availableY){
        void flow.setCenter(at.x+dx-Math.min(availableX,Math.max(-availableX,dx)),at.y+dy-Math.min(availableY,Math.max(-availableY,dy)),{zoom:view.zoom,duration:220})
      }
    }
    const n=tile(uid(),x,y,w,h,data)
    change(b=>({...b,nodes:[...b.nodes.map(t=>t.selected?{...t,selected:false}:t),{...n,selected:true}]}))
    if(drawingMode&&data.kind==='drawing')return
    switchTool()
    if(n.data.kind==='note')open(n.id)
  }
  async function upload(file:File,p?:XYPosition){
    try{
      const cover=await imageData(file),img=new Image()
      img.src=cover;await img.decode()
      const ratio=img.width/img.height
      insert({kind:'photo',cover},Math.max(90,Math.min(360,320*ratio)),Math.max(80,Math.min(320,360/ratio)),p)
    }catch{notify(t('تعذّر فتح الصورة. اختر صورة بحجم أقل من 30 ميجابايت.','Could not open the image. Choose one under 30 MB.'))}
  }
  function remove(ids:string[]){
    change(b=>({...b,nodes:b.nodes.map(n=>ids.includes(n.id)?{...n,selected:false,data:{...n.data,removed:Date.now()}}:n)}))
    notify(t('نُقل إلى سلة المحذوفات','Moved to Trash'))
    switchTool()
  }
  function patch(id:string,data:Partial<Card>){
    change(b=>({...b,nodes:b.nodes.map(n=>n.id===id?{...n,data:{...n.data,...data,updated:Date.now()}}:n)}))
  }
  function act(id:string,action:Action,payload?:string){
    const n=nodes.find(t=>t.id===id)
    if(!n)return
    switch(action){
      case 'edit':if(n.data.kind==='note')open(id);else props(id); break
      case 'style':props(id);break
      case 'link':switchTool('link');from(id);break
      case 'favorite':patch(id,{favorite:!n.data.favorite});break
      case 'alarm':alarm(n.data.title,undefined,n.id);break
      case 'remove':remove([id]);break
      case 'toggle':patch(id,{html:payload});break
    }
  }
  function connect(c:Connection){
    if(c.source===c.target)return
    if(edges.some(e=>e.source===c.source&&e.target===c.target||e.target===c.source&&e.source===c.target)){
      notify(t('العنصران متصلان بالفعل','These items are already connected'));switchTool();return
    }
    const wire:Wire={...c,id:uid(),type:'wire',data:{color:'#9484ea'}}
    change(b=>({...b,edges:[...b.edges,wire]}))
    switchTool()
  }
  function pick(id:string){
    if(!first||!visible.has(first)){from(id);return}
    const a=nodes.find(n=>n.id===first)!,b=nodes.find(n=>n.id===id)!
    const dx=b.position.x+b.width!/2-a.position.x-a.width!/2,dy=b.position.y+b.height!/2-a.position.y-a.height!/2
    const [sourceHandle,targetHandle]=Math.abs(dx)>Math.abs(dy)?dx<0?['l','r']:['r','l']:dy<0?['t','b']:['b','t']
    connect({source:first,target:id,sourceHandle,targetHandle})
  }
  function typing(e:Event){
    return document.querySelector('dialog[open],.ne-overlay,[aria-modal="true"]')||/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)||(e.target as HTMLElement).isContentEditable
  }
  function key(e:KeyboardEvent){
    if(typing(e)||e.defaultPrevented)return
    if(e.key==='Escape'){
      if(selected.length)selectAll(false)
      else if(context)setContext(undefined)
      else if(full&&mode==='select'&&!popover)toggleFull()
      switchTool()
    }
    if(e.key==='Delete'||e.key==='Backspace'){
      if(selected.length)remove(selected.map(n=>n.id))
      else if(edges.some(x=>x.selected)) change(b=>({...b,edges:b.edges.filter(x=>!x.selected)}))
    }
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyD'&&selected.length){e.preventDefault();duplicate(selection)}
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyA'){e.preventDefault();switchTool();selectAll(true)}
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Enter'&&selected.length===1)act(selected[0].id,'edit')
    if(e.code==='KeyV')switchTool()
    if(e.code==='KeyM')switchTool('box')
    if(e.code==='KeyH')switchTool('hand')
    if(e.code==='KeyP')switchTool('draw')
    if(e.code==='KeyN')insert({kind:'note'})
    if(e.code==='KeyF')fit()
  }
  useEffect(()=>{
    function copy(e:ClipboardEvent){
      if(typing(e)||!selected.length||!e.clipboardData)return
      e.preventDefault()
      clipboard={selection,key:uid()}
      e.clipboardData.setData(selectionMime,clipboard.key)
      notify(selected.length===1?t('تم نسخ العنصر','Item copied'):t('تم نسخ العناصر والوصلات بينها','Items and connections copied'))
    }
    function paste(e:ClipboardEvent){
      if(typing(e))return
      if(clipboard&&e.clipboardData?.getData(selectionMime)===clipboard.key){
        e.preventDefault();duplicate(clipboard.selection,center());return
      }
      const file=e.clipboardData?.files[0]
      if(file?.type.startsWith('image/')){e.preventDefault();void upload(file)}
    }
    window.addEventListener('keydown',key);window.addEventListener('paste',paste);window.addEventListener('copy',copy)
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('paste',paste);window.removeEventListener('copy',copy)}
  })
  const drawingMode=mode==='draw'
  const screenPoint=(e:PointerEvent)=>({x:e.clientX,y:e.clientY})
  function finish(e:PointerEvent){
    if(!points.length)return
    const data=[...points,screenPoint(e)].map(point=>flow.screenToFlowPosition(point))
    const xs=data.map(p=>p.x),ys=data.map(p=>p.y)
    const x=Math.min(...xs)-5,y=Math.min(...ys)-5,w=Math.max(...xs)-x+5,h=Math.max(...ys)-y+5
    const drawing=data.map(p=>(p.x-x).toFixed(1)+','+(p.y-y).toFixed(1)).join(' ')
    insert({kind:'drawing',drawing,box:'0 0 '+w+' '+h,ink,stroke:weight},w,h,{x:x+w/2,y:y+h/2})
    draw([])
  }
  const active=(m:Mode)=>mode===m&&!popover?'active':''
  return <Tools.Provider value={{act,linkFrom:first,open,resizable:selecting&&selected.length===1,extraHandles}}>
    <div className={'stage mode-'+mode+(selected.length>1?' group-selected':'')} ref={stage} dir="ltr" data-paper={board.paper||'default'} style={{background:board.paper||'var(--canvas)'}}
      onDrop={e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)void upload(file,flow.screenToFlowPosition({x:e.clientX,y:e.clientY}))}}
      onDragOver={e=>e.preventDefault()} onPointerDownCapture={e=>{
        if(!(e.target as Element).closest('.map-ui'))pop(null)
        if(context&&!(e.target as Element).closest('.canvas-menu'))setContext(undefined)
      }}>
      <ReactFlow<Tile,Wire> nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        minZoom={.06} maxZoom={4} defaultViewport={initial} onInit={()=>{
          if(!stage.current)return
          setInitialized(true)
          if(viewRequest)return
          const {width,height}=bounds()
          if(!initial||initial.width!==width||initial.height!==height)fit(0)
          else setZoom(initial.zoom)
        }}
        onMove={(_,v)=>{setZoom(v.zoom);if(context)setContext(undefined)}} onMoveEnd={(_,v)=>{try{
          if(!stage.current)return
          const {width,height}=bounds()
          localStorage.setItem(storageKey,JSON.stringify({...v,width,height}))
        }catch{}}}
        connectionMode={ConnectionMode.Loose} onConnect={connect}
        nodesDraggable={selecting} nodesConnectable={selecting} elementsSelectable={selecting}
        elevateNodesOnSelect={false} selectionOnDrag={mode==='box'} selectionMode={SelectionMode.Partial}
        selectionKeyCode={selecting?'Shift':null} multiSelectionKeyCode={['Control','Meta']}
        onNodesChange={changes=>{
          const cmds=changes.filter(c=>{
            if(c.type!=='position'&&c.type!=='dimensions')return true
            if(pinned.has(c.id))return false
            return c.type!=='dimensions'||c.setAttributes||c.resizing!==undefined
          })
          if(!cmds.length)return
          const moving=cmds.some(c=>c.type==='position'||c.type==='dimensions')
          if(moving&&!gesture.current)gesture.current='move-'+uid()
          change(b=>({...b,nodes:applyNodeChanges(cmds,b.nodes)}),moving?gesture.current:'silent')
          if(cmds.some(c=>c.type==='position'&&c.dragging===false||c.type==='dimensions'&&c.resizing===false))gesture.current=''
        }}
        onEdgesChange={cs=>change(b=>({...b,edges:applyEdgeChanges(cs,b.edges)}),'silent')}
        deleteKeyCode={null} zoomOnDoubleClick={false} panOnDrag={mode==='box'?[1,2]:true}
        onNodeClick={(_,n)=>{if(mode==='link')pick(n.id)}}
        onNodeDoubleClick={(_,n)=>{if(selecting)act(n.id,'edit')}}
        onNodeContextMenu={(e,n)=>{e.preventDefault();props(n.id)}}
        onPaneContextMenu={e=>{
          e.preventDefault()
          if(!('clientX' in e))return
          const {left,top,width,height}=bounds()
          const at=flow.screenToFlowPosition({x:e.clientX,y:e.clientY})
          switchTool();selectAll(false)
          setContext({at,left:Math.max(8,Math.min(e.clientX-left,width-224)),top:Math.max(8,Math.min(e.clientY-top,height-244))})
        }}
        onEdgeClick={(_,e)=>edgeProps(e.id)}
        onDoubleClick={e=>{if(mode==='select'&&(e.target as Element).classList.contains('react-flow__pane'))insert({kind:'note'},252,176,flow.screenToFlowPosition({x:e.clientX,y:e.clientY}))}}
        attributionPosition="bottom-center">
        {board.bg!=='plain'&&<Background variant={board.bg==='grid'?BackgroundVariant.Lines:BackgroundVariant.Dots} size={1.18} gap={22} color={board.bg==='grid'?'var(--map-grid,#e5e6ed)':'var(--map-dot,#d8d9e4)'}/>}
        {mini&&<MiniMap ariaLabel={t('خريطة مصغرة','Minimap')} pannable zoomable position="bottom-right" maskColor="#8184a82c" nodeColor={n=>String(n.data.color)==='#ffffff'?'#c2bafb':String(n.data.color)}/>}
      </ReactFlow>
      {selecting&&!popover&&selected.length>0&&<SelectionTools key={selected.map(n=>n.id).join('|')} items={selected} act={act} lock={lock} stack={stack} align={align} duplicate={()=>duplicate(selection)} remove={()=>remove(selected.map(n=>n.id))} clear={()=>selectAll(false)}/>}
      {drawingMode&&<svg className="sketch-layer" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);draw([screenPoint(e)])}}
        onPointerMove={e=>{if(points.length)draw([...points,screenPoint(e)])}} onPointerCancel={()=>draw([])} onPointerUp={finish}>
        {points.length>0&&<polyline fill="none" points={points.map(p=>(p.x-bounds().left)+','+(p.y-bounds().top)).join(' ')} stroke={ink} strokeWidth={weight*zoom} strokeLinejoin="round" strokeLinecap="round"/>}
      </svg>}
      <div className="map-ui tools-bar bar">
        <Btn title={t('تحديد (V)','Select (V)')} className={active('select')} onClick={()=>switchTool()}><MousePointer2 fill="currentColor"/></Btn>
        <Btn title={t('تحديد مجموعة (M)','Select multiple items (M)')} className={active('box')} onClick={()=>switchTool(mode==='box'?'select':'box')}><SquareDashedMousePointer/></Btn>
        <Btn title={t('تحريك الخريطة (H)','Pan map (H)')} className={active('hand')} onClick={()=>switchTool('hand')}><Hand/></Btn><i/>
        <Btn title={t('إضافة ملاحظة (N)','Add note (N)')} onClick={()=>insert({kind:'note'})}><StickyNote/></Btn>
        <Btn title={t('نص','Text')} onClick={()=>addText()}><Type/></Btn>
        <Btn title={t('أشكال','Shapes')} className={popover==='shape'?'active':''} onClick={()=>{switchTool();pop(popover==='shape'?null:'shape')}}><ShapesIcon/><ChevronDown className="tiny"/></Btn>
        <Btn title={t('إضافة صورة','Add image')} onClick={()=>chooseImage()}><ImagePlus/></Btn>
        <input type="file" hidden ref={input} accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f,imageAt.current);e.target.value=''}}/>
        <Btn title={t('رسم حر (P)','Draw (P)')} className={active('draw')} onClick={()=>switchTool(mode==='draw'?'select':'draw')}><Pencil/></Btn>
        <i/><Btn title={t('الربط بين عنصرين','Connect two items')} className={active('link')} onClick={()=>switchTool(mode==='link'?'select':'link')}><Spline/></Btn>
        {popover==='shape'&&<div className="floating shapes-pop"><Shapes change={shape=>insert({kind:'shape',shape,color:palette[1],ink:'#6857df'},180,144)}/></div>}
        {mode==='box'&&!selected.length&&<div className="floating connect-help" dir={dir}>{t('اسحب لتحديد أكثر من عنصر','Drag to select multiple items')}<Btn title={t('إلغاء تحديد المجموعة','Cancel multiple selection')} onClick={()=>switchTool()}><X/></Btn></div>}
        {mode==='link'&&<div className="floating connect-help" dir={dir}>{first?t('اختر العنصر الثاني','Choose the second item'):t('اختر العنصر الأول للربط','Choose the first item')}<Btn title={t('إلغاء الربط','Cancel connection')} onClick={()=>switchTool()}><X/></Btn></div>}
        {drawingMode&&<div className="floating draw-controls" dir={dir}><Swatches value={ink} change={setInk}/><label className="line">{t('السُمك','Width')}<input type="range" min={1} max={18} value={weight} onChange={e=>stroke(+e.target.value)}/><Btn title={t('إنهاء الرسم','Finish drawing')} onClick={()=>switchTool()}><Check/></Btn></label></div>}
      </div>
      {context&&<div dir={dir} className="map-ui canvas-menu floating" style={{left:context.left,top:context.top}}>
        <button onClick={()=>insert({kind:'note'},252,176,context.at)}><StickyNote/>{t('ملاحظة هنا','Add note here')}<kbd>N</kbd></button>
        <button onClick={()=>addText(context.at)}><Type/>{t('نص هنا','Add text here')}</button>
        <button onClick={()=>chooseImage(context.at)}><ImagePlus/>{t('صورة هنا','Add image here')}</button>
        <hr/>
        <button disabled={!nodes.length} onClick={()=>{selectAll(true);setContext(undefined)}}><SquareDashedMousePointer/>{t('تحديد الكل','Select all')}<kbd dir="ltr">Ctrl A</kbd></button>
        <button onClick={()=>{fit();setContext(undefined)}}><Scan/>{t('عرض الخريطة كاملة','Fit map to view')}<kbd>F</kbd></button>
      </div>}
      {!nodes.length&&!drawingMode&&<div className="empty-map" dir={dir}><StickyNote/><h2>{t('ابدأ بملاحظة','Start with a note')}</h2><p>{t('انقر مرتين في أي مكان، أو اسحب صورة إلى الخريطة.','Double-click anywhere or drag an image onto the map.')}</p><button className="primary" onClick={()=>insert({kind:'note'})}><Plus/> {t('ملاحظة جديدة','New note')}</button></div>}
      <div className="map-ui bottom-left">
        <div className="bar"><Btn title={t('تصغير','Zoom out')} onClick={()=>void flow.zoomOut({duration:180})}><Minus/></Btn>
          <button className="zoom-label" title={t('حجم 100%','Zoom to 100%')} onClick={()=>void flow.zoomTo(1,{duration:200})}>{Math.round(zoom*100)}%</button>
          <Btn title={t('تكبير','Zoom in')} onClick={()=>void flow.zoomIn({duration:180})}><Plus/></Btn><i/>
          <Btn title={t('إظهار الخريطة بالكامل (F)','Fit map to view (F)')} onClick={()=>fit()}><Scan/></Btn>
        </div>
        <div className="bar history"><Btn title={t('تراجع','Undo')} disabled={!canUndo} onClick={undo}><Undo2/></Btn><Btn title={t('إعادة','Redo')} disabled={!canRedo} onClick={redo}><Redo2/></Btn></div>
      </div>
      <div className="map-ui bottom-right">
        <div className="bar">
          <Btn className={popover==='paper'?'active':''} title={t('خلفية الخريطة','Map background')} onClick={()=>pop(popover==='paper'?null:'paper')}><Grid2X2/></Btn>
          <Btn title={t('ترتيب الخريطة','Arrange map')} onClick={arrange}><Network/></Btn>
          <Btn title={t('خريطة مصغرة','Minimap')} className={mini?'active':''} onClick={()=>minimap(!mini)}><MapIcon/></Btn>
          <Btn title={full?t('إظهار القوائم','Show menus'):t('وضع التركيز','Focus mode')} onClick={toggleFull}>{full?<Minimize/>:<Maximize/>}</Btn>
        </div>
        <div className="bar help"><Btn title={t('دليل الاستخدام','User guide')} onClick={help}><HelpCircle/></Btn></div>
        {popover==='paper'&&<div className="floating paper-pop" dir={dir}><div className="paper-btns">{(['dots','grid','plain'] as const).map((bg,i)=><button key={bg} className={board.bg===bg?'active':''} onClick={()=>change(b=>({...b,bg}))}>{[t('نقط','Dots'),t('مربعات','Grid'),t('سادة','Plain')][i]}</button>)}</div>
          <Swatches colors={['#edf5ff','#ffffff','#f8f5ee','#ecf7f5','#f3effe','#ffefed','#243047']} value={board.paper||'#f8f9fc'} change={paper=>change(b=>({...b,paper}))}/>
          <button className="theme-paper" aria-pressed={!board.paper} onClick={()=>change(b=>({...b,paper:undefined}))}>{t('استخدام لون السمة','Use theme color')}{!board.paper&&<Check size={16}/>}</button></div>}
      </div>
      {node&&<Properties key={node.id} initial={node.data} close={()=>props('')} save={d=>patch(node.id,d)}/>}
      {draftText&&<Properties initial={{kind:'text',title:'',color:'#ffffff',html:'',ink:'#272c42',size:25,updated:Date.now()}} close={()=>textDraft(undefined)} save={d=>insert(d,208,78,draftText.at)}/>}
      {edge&&<EdgePropsDialog edge={edge} close={()=>edgeProps('')} save={data=>change(b=>({...b,edges:b.edges.map(e=>e.id===edge.id?{...e,data}:e)}))} remove={()=>change(b=>({...b,edges:b.edges.filter(e=>e.id!==edge.id)}))}/>}
    </div>
  </Tools.Provider>
}
