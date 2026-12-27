import {t as tr,dir} from './i18n'
import {useEffect, useRef, type ButtonHTMLAttributes, type ReactNode} from 'react'
import {X,Check,Palette,Plane,Target,Lightbulb,BookOpen,Heart,Layers,Map,GraduationCap,BriefcaseBusiness,Music, PencilRuler,Flower2, type LucideIcon} from 'lucide-react'
import {inks} from './model'

export function Btn({title,children,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{title:string}){
  return <button type="button" aria-label={title} title={title} className={'icon-btn '+className} {...props}>{children}</button>
}
export function Modal({title,close,children,wide=false}:{title:string,close:()=>void,children:ReactNode,wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const d=ref.current!; d.showModal();return ()=>d.close()},[])
  return <dialog ref={ref} dir={dir} aria-label={title} className={'modal'+(wide?' wide':'')} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div><header><h2>{title}</h2><Btn title={tr("إغلاق","Close")} onClick={close}><X/></Btn></header>{children}</div>
  </dialog>
}
export function Swatches({value,change,colors=inks}:{value:string,change:(c:string)=>void,colors?:string[]}){
  return <div className="swatches">
    {colors.map(color=><button key={color} type="button" aria-label={tr("لون ","Color ")+color} title={color} style={{background:color}} className={color===value?'chosen':''} onClick={()=>change(color)}>{color===value&&<Check/>}</button>)}
    <label title={tr("لون مخصص","Custom color")}><Palette/><input aria-label={tr("لون مخصص","Custom color")} type="color" value={value} onChange={e=>change(e.target.value)}/></label>
  </div>
}
const icons:Record<string,LucideIcon>={plane:Plane,target:Target,idea:Lightbulb,book:BookOpen,heart:Heart,layers:Layers,map:Map,study:GraduationCap,work:BriefcaseBusiness,music:Music,design:PencilRuler,flower:Flower2}
export const boardIcons = Object.keys(icons)
export function BoardIcon({icon}:{icon:string}){
  const Icon=Object.hasOwn(icons,icon)?icons[icon]:Map
  return <Icon color={['#6758dc','#ec7285','#e8a332','#3884d2','#ec7285','#1ba881'][boardIcons.indexOf(icon)%6]}/>
}
