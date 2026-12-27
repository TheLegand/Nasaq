import {t,dir} from './i18n.ts'
import {memo,createContext,useContext,useMemo,useId,type CSSProperties} from 'react'
import {Handle,Position,NodeResizer,BaseEdge,getBezierPath,getSmoothStepPath,getStraightPath,type NodeProps,type EdgeProps} from '@xyflow/react'
import {CalendarDays,Ellipsis,LockKeyhole,Star,MapPin,Wallet,SquareCheckBig,Lightbulb,Flower2,Heart,Book,Plane,BriefcaseBusiness,Music,Utensils, type LucideIcon} from 'lucide-react'
import {type Tile,type Wire,type Card,type Shape} from './model'
import {clean} from './storage'
import {Btn} from './ui'

export type Action='edit'|'style'|'link'|'favorite'|'remove'|'alarm'|'toggle'
type Actions={act:(id:string,action:Action,payload?:string)=>void,linkFrom?:string,open:(id:string)=>void,resizable:boolean,extraHandles:Set<string>}
export const Tools=createContext<Actions>(null!)
const cardIcons:Record<string,LucideIcon>={pin:MapPin,wallet:Wallet,check:SquareCheckBig,bowl:Utensils,idea:Lightbulb,flower:Flower2,heart:Heart,book:Book,plane:Plane,case:BriefcaseBusiness,music:Music,star:Star}
export const symbols=['','japan',...Object.keys(cardIcons)]
export function SymbolIcon({name}:{name:string}){
  if(name==='japan')return <i className="flag-jp"/>
  const Icon=cardIcons[name]
  return Object.hasOwn(cardIcons,name)?<Icon/>:<>—</>
}
const paths:Record<Shape,string>={
  rectangle:'M9 1H91Q99 1 99 10V90Q99 99 91 99H9Q1 99 1 90V10Q1 1 9 1Z',
  ellipse:'M50 1A49 49 0 1 0 50 99A49 49 0 1 0 50 1Z',
  triangle:'M50 1L99 99H1Z',diamond:'M50 1L99 50L50 99L1 50Z',hexagon:'M25 1H75L99 50L75 99H25L1 50Z',
  star:'M50 1L64 33L99 37L72 61L80 98L50 79L20 98L28 61L1 37L36 33Z',
  heart:'M50 99C-40 29 15 -31 50 18C85 -31 140 29 50 99Z',
  cloud:'M23 91C-4 91 -6 43 17 42C15 7 52 -6 62 23C78 10 96 30 88 51C104 55 102 91 82 91Z',
  arrow:'M1 30H60V1L99 50L60 99V70H1Z',bubble:'M13 1H87Q99 1 99 13V67Q99 80 87 80H40L19 99L23 80H13Q1 80 1 67V13Q1 1 13 1Z',
  parallelogram:'M20 1H99L80 99H1Z',pentagon:'M50 1L99 39L81 99H19L1 39Z',
}
export const shapeNames:Record<Shape,string>={rectangle:t('مستطيل','Rectangle'),ellipse:t('دائرة','Circle'),triangle:t('مثلث','Triangle'),diamond:t('معين','Diamond'),hexagon:t('سداسي','Hexagon'),star:t('نجمة','Star'),heart:t('قلب','Heart'),cloud:t('سحابة','Cloud'),arrow:t('سهم','Arrow'),bubble:t('فقاعة','Speech bubble'),parallelogram:t('متوازي أضلاع','Parallelogram'),pentagon:t('خماسي','Pentagon')}
export function ShapeArt({shape,fill='transparent',stroke='currentColor',w=1.75}:{shape:Shape,fill?:string,stroke?:string,w?:number}){
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" width="100%" height="100%"><path d={paths[shape]} vectorEffect="non-scaling-stroke" fill={fill} stroke={stroke} strokeWidth={w} strokeLinejoin="round"/></svg>
}

export function PlaneArt({ink}:{ink:string}){
  return <svg width="100%" height="100%" viewBox="0 0 242 104" fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 74C56 91 116 63 92 40C72 21 54 66 100 74C126 80 154 63 177 40" strokeWidth="2.4" strokeDasharray="6 7"/>
    <g transform="rotate(7 203 31)" strokeWidth="2.4">
      <path d="M164 31L230 5L211 59L195 40L183 53L181 37Z" fill="#f1edff"/>
      <path d="M183 53L182 37L230 5L192 38L195 40Z" fill="#a99af6"/>
      <path d="M192 38L211 59L230 5Z" fill="#c8bfff"/>
    </g>
  </svg>
}
export function CardArt({data:d}:{data:Card}){
  const ink=d.ink||'#6758db'
  return <div className={'art art-'+d.kind+' art-'+d.shape} data-ink={d.ink} style={{color:ink,fontSize:d.size||20}}>
    {d.kind==='shape'&&<ShapeArt shape={d.shape||'rectangle'} fill={d.color} stroke={ink} w={d.stroke??2}/>}
    {d.kind==='drawing'?<svg width="100%" height="100%" viewBox={d.box} preserveAspectRatio="none" overflow="visible"><polyline stroke={ink} fill="none" strokeWidth={d.stroke||3} points={d.drawing} strokeLinecap="round" strokeLinejoin="round"/></svg>:
    d.kind==='plane'?<PlaneArt ink={ink}/>:<span dir="auto">{d.title}</span>}
  </div>
}
const handles:[string,Position,string?][]=[['l',Position.Left],['r',Position.Right],['t',Position.Top],['b',Position.Bottom]]
const extras:[string,Position,string][]=[['l1',Position.Left,'28%'],['l2',Position.Left,'75%'],['r1',Position.Right,'28%'],['r2',Position.Right,'75%']]
export function RichPreview({id,html}:{id:string,html:string}){
  const {act,open}=useContext(Tools)
  const mark=useMemo(()=>({__html:clean(html)}),[html])
  return <div dir="auto" className="rich-text note-snippet" dangerouslySetInnerHTML={mark} onPointerDown={e=>{if((e.target as Element).closest('input,a,label'))e.stopPropagation()}} onClick={e=>{
    const target=e.target as HTMLElement
    const link=target.closest('a')
    if(link){e.stopPropagation();const href=link.getAttribute('href');if(href?.startsWith('#note-')){e.preventDefault();open(href.slice(6))}}
    const li=target.closest('li[data-checked]')
    if(li&&target.closest('input,label')){
      e.stopPropagation()
      if(!target.closest('input'))return
      const next=e.currentTarget.cloneNode(true) as Element
      next.querySelectorAll('li[data-checked]').forEach(item=>{
        const box=item.querySelector('input')!
        if(!box)return
        box.toggleAttribute('checked',box.checked)
        item.setAttribute('data-checked',String(box.checked))
      })
      act(id,'toggle',next.innerHTML)
    }
  }}/>
}

function TileView({id,data:d,selected,dragging}:NodeProps<Tile>){
  const {act,linkFrom,resizable,extraHandles}=useContext(Tools)
  const photo=d.kind==='photo',note=d.kind==='note'
  const shapeStyle={transform:'rotate('+(d.rotate||0)+'deg)','--paper':d.color,'--tone':d.ink||'#685ada'} as CSSProperties
  return <div className={'tile '+(linkFrom===id?'linking ':'')+(d.locked?'is-locked':'')}>
    {d.locked&&<span title={t('الموضع والحجم مثبّتان','Position and size locked')} className="lock-flag"><LockKeyhole size={14}/></span>}
    <NodeResizer isVisible={resizable&&selected&&!dragging&&!d.locked} minWidth={note?165:40} minHeight={note?82:36} maxWidth={20000} maxHeight={20000} color="var(--accent)" />
    <div className="tile-body" style={shapeStyle} dir={dir}>
      {note?<article className={'map-note '+(d.cover?'covered ':'')+'sym-'+d.icon} style={{fontSize:d.size}}>
        {d.cover&&<img className="map-cover" src={d.cover} alt="" draggable={false}/>}
        <div className="note-info">
          <div className="note-head">{d.icon&&<SymbolIcon name={d.icon}/>}<b dir="auto">{d.title||t('بدون عنوان','Untitled')}</b>
            {d.favorite&&<Star className="starred mini-star"/>}
            <Btn title={t('تعديل الملاحظة','Edit note')} className="nodrag note-more" onClick={()=>act(id,'edit')}><Ellipsis/></Btn>
          </div>
          <div className="snippet-wrap">{d.icon==='japan'&&<CalendarDays/>}<RichPreview id={id} html={d.html}/></div>
        </div>
      </article>:photo?<div className={'photo '+(d.frame?'framed':'')}>
        {d.cover&&<img draggable={false} alt={d.title} src={d.cover}/>}
        {d.title&&<div dir="auto">{d.title} {d.frame&&<Heart strokeWidth={2.3}/>}</div>}
      </div>:<CardArt data={d}/>}
      <span className="tile-selection-ring" aria-hidden="true"/>
    </div>
    {[...handles,...(extraHandles.has(id)?extras:[])].map(([key,pos,top])=><Handle key={key} type="source" id={key} className={top?'extra':''} position={pos} style={{top}}/>)}
  </div>
}
export const nodeTypes={tile:memo(TileView)}
function Connector(props:EdgeProps<Wire>){
  const {selected,data,sourceX,sourceY,targetX,targetY}=props
  const marker='tip-'+useId()
  const color=selected?'#6553ea':data?.color||'#9b8bec'
  const [path,x,y]=data?.line==='line'?getStraightPath(props):data?.line==='smooth'?getSmoothStepPath({...props,borderRadius:14}):getBezierPath({...props,curvature:.35})
  return <>
    {data?.arrow&&<defs><marker id={marker} markerWidth="14" markerHeight="14" refX="12" refY="7" orient="auto" markerUnits="userSpaceOnUse">
      <path d="M1 1L13 7L1 13L4 7Z" fill={color} stroke={color} strokeLinejoin="round"/>
    </marker></defs>}
    <BaseEdge path={path} style={{stroke:color,strokeWidth:selected?3.5:2.6,strokeDasharray:data?.dashed?'7 6':undefined}} markerEnd={data?.arrow?'url(#'+marker+')':undefined} interactionWidth={20}/>
    <g fill={color} stroke="white" strokeWidth="1" pointerEvents="none"><circle cx={sourceX} cy={sourceY} r="4.6"/>{!data?.arrow&&<circle cx={targetX} cy={targetY} r="4.6"/>}</g>
    {data?.text&&<text x={x} y={y} fill="#31344c" stroke="white" strokeWidth="6" paintOrder="stroke" dominantBaseline="middle" textAnchor="middle" fontSize="15">{data.text}</text>}
  </>
}
export const edgeTypes={wire:memo(Connector)}
