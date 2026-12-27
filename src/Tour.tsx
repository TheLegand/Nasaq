import {t,english,dir} from './i18n.ts'
import {useEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react'
import {ArrowLeft,ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, List, Maximize2, Minimize2, MonitorPlay, Pencil, X} from 'lucide-react'
import {BoardSketch} from './BoardSketch'
import {Download} from 'lucide-react'
import {ExportTour} from './ExportTour'
import type {Board} from './model'
import {onRoute} from './studioModel'
import {clean} from './storage'
import {Btn} from './ui'

function readingCopy(html:string){
  const node=document.createElement('template')
  node.innerHTML=clean(html)
  node.content.querySelectorAll('input').forEach(box=>{box.disabled=true})
  return node.innerHTML
}

export function Tour({board,start,close,open}:{board:Board,start?:string,close:()=>void,open:(id:string)=>void}){
  const path=useMemo(()=>onRoute(board,start),[board,start])
  const [cursor,select]=useState(0)
  const [immersive,expand]=useState(false)
  const [exporting,share]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const stage=useRef<HTMLElement>(null)
  const current=path[cursor]
  const card=current?.data
  const last=cursor===path.length-1
  const html=useMemo(()=>readingCopy(card?.html||''),[card])
  useEffect(()=>{const d=dialog.current!;d.showModal();return()=>d.close()},[])
  useEffect(()=>{
    if(stage.current)stage.current.scrollTop=0
    list.current?.querySelector('[aria-current="step"]')?.scrollIntoView({block:'nearest'})
  },[cursor,immersive])
  function move(id:string){const i=path.findIndex(n=>n.id===id);if(i!==-1)select(i)}
  function step(delta:number){select(i=>Math.max(0,Math.min(i+delta,path.length-1)))}
  function keys(e:KeyboardEvent){
    e.stopPropagation()
    if(['ArrowLeft','ArrowRight','PageDown','PageUp','Home','End'].includes(e.key)){
      e.preventDefault()
      if(e.key==='Home')select(0)
      else if(e.key==='End')select(path.length-1)
      else step([english?'ArrowRight':'ArrowLeft','PageDown'].includes(e.key)?1:-1)
    }
    if(!e.ctrlKey&&!e.metaKey&&e.code==='KeyF')expand(!immersive)
  }
  return <><dialog ref={dialog} aria-label={t('جولة الخريطة','Map tour')} className={'ns-tour'+(immersive?' ns-cinema':'')} onCancel={close} onKeyDown={keys} dir={dir}>
    <header>
      <button className="ns-tour-exit" onClick={close}>{english?<ArrowLeft/>:<ArrowRight/>}{t('الخريطة','Map')}</button>
      <span className="ns-tour-name"><MonitorPlay/><bdi>{board.title}</bdi></span>
      <span className="grow"/>
      <button className="ns-share" aria-label={t('تصدير الجولة','Export tour')} title={t('تصدير الجولة','Export tour')} onClick={()=>share(true)}><Download/><span>{t('تصدير','Export')}</span></button>
      <Btn className="ns-toggle-outline" title={immersive?t('عرض الفهرس','Show outline'):t('إخفاء الفهرس','Hide outline')} onClick={()=>expand(!immersive)}>{immersive?<Minimize2/>:<Maximize2/>}</Btn>
      <Btn title={t('إنهاء الجولة','End tour')} onClick={close}><X/></Btn>
    </header>
    {current&&<div className="ns-tour-space">
      {!immersive&&<aside className="ns-route">
        <div className="ns-route-map"><BoardSketch board={board} active={current.id} notesOnly move={move}/></div>
        <h3><List/>{t('مسار العرض','Tour outline')}</h3>
        <div ref={list}>{path.map((n,i)=><button key={n.id} aria-current={i===cursor?'step':undefined} onClick={()=>select(i)}>
          <span>{String(i+1).padStart(2,'0')}</span><bdi>{n.data.title||t('بدون عنوان','Untitled')}</bdi>{i===cursor&&(english?<ChevronRight/>:<ChevronLeft/>)}
        </button>)}</div>
      </aside>}
      <div className="ns-slide-wrapper">
        <article ref={stage} key={current.id} className={'ns-slide'+(card.cover?' ns-slide-with-cover':'')} style={{'--sheet':card.color} as CSSProperties}>
          {card.cover&&<img className={'ns-slide-cover'+(card.kind==='photo'?' ns-slide-photo':'')} src={card.cover} alt={card.title}/>}
          <div className="ns-slide-content">
            <div className="ns-slide-sub" aria-live="polite" aria-atomic="true"><BookOpen/><bdi>{board.title}</bdi><span>·</span><bdi dir="ltr">{cursor+1} / {path.length}</bdi></div>
            <h1 dir="auto">{card.title||t('بدون عنوان','Untitled')}</h1>
            <div dir="auto" className="ns-slide-body" onClick={e=>{
              const target=(e.target as HTMLElement).closest('a')
              if(!target)return
              const href=target.getAttribute('href')||''
              if(href.startsWith('#note-')){
                e.preventDefault()
                const id=href.slice(6)
                if(path.some(n=>n.id===id))move(id)
                else open(id)
              }
            }} dangerouslySetInnerHTML={{__html:html}}/>
          </div>
        </article>
        <footer>
          <button className="ns-tour-open" onClick={()=>open(current.id)}><Pencil/>{t('فتح للتعديل','Open to edit')}</button>
          <div className="ns-tour-pages">
            <Btn title={t('السابق','Previous')} disabled={!cursor} onClick={()=>step(-1)}>{english?<ChevronLeft/>:<ChevronRight/>}</Btn>
            <span dir="ltr">{cursor+1} / {path.length}</span>
            <button className="ns-next" onClick={()=>last?close():step(1)}>{last?t('إنهاء','Finish'):t('التالي','Next')}{last?<Check/>:english?<ArrowRight/>:<ArrowLeft/>}</button>
          </div>
        </footer>
      </div>
    </div>}
    <progress max={path.length||1} value={cursor+1} aria-label={t('تقدّم الجولة','Tour progress')}/>
  </dialog>
  {exporting&&<ExportTour name={board.title} slides={path} close={()=>share(false)}/>}
  </>
}
