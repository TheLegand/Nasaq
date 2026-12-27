import {useLayoutEffect,useRef,useState} from 'react'
import type {Editor} from '@tiptap/react'
import {CornerDownLeft,FilePlus2,FileText,Heading1,Heading2,ImagePlus,Link2,List,ListChecks,ListOrdered,Quote,SeparatorHorizontal,type LucideIcon} from 'lucide-react'
import {normalize,score} from './studioModel'
import {uid} from './model'
import {t,english} from './i18n.ts'
import './inline.css'

type Reference={id:string,title:string,board?:string}
type Props={
  editor:Editor,notes:Reference[],current:string,createLink:(id:string,name:string)=>void,insertImage:()=>void
}
type Option={icon:LucideIcon,title:string,detail?:string,choose:()=>void}
type Token={mode:'link'|'block',query:string,from:number,to:number}

function token(editor:Editor):Token|undefined{
  if(editor.isDestroyed||!editor.isFocused||editor.isActive('codeBlock')||editor.isActive('code')||editor.isActive('link'))return
  const {empty,$from}=editor.state.selection
  if(!empty||!$from.parent.isTextblock)return
  const end=$from.parentOffset
  const text=$from.parent.textBetween(Math.max(0,end-82),end,'','\uFFFC')
  const link=/\[\[([^\[\]\uFFFC]{0,75})$/.exec(text)
  if(link&&!text.slice(0,link.index).endsWith('\\'))return {mode:'link',query:link[1],from:$from.pos-link[0].length,to:$from.pos}
  if(end<=50&&/^\/[^/\uFFFC]*$/.test(text))return {mode:'block',query:text.slice(1),from:$from.pos-text.length,to:$from.pos}
}

export function InlineMenu(props:Props){
  const active=token(props.editor)
  return active?<Picker {...props} target={active} key={active.mode+active.from+'-'+active.query}/>:null
}

function Picker({editor,notes,current,createLink,insertImage,target}:Props & {target:Token}){
  const [index,select]=useState(0)
  const [hidden,hide]=useState(false)
  const root=useRef<HTMLDivElement>(null)
  const linking=target.mode==='link'
  const word=target.query.trim()
  const range={from:target.from,to:target.to}

  function insert(id:string,title:string){
    const inserted=editor.chain().focus().insertContentAt(range,{
      type:'text',text:title,marks:[{type:'link',attrs:{href:'#note-'+id}}],
    }).command(({tr,state})=>{tr.removeStoredMark(state.schema.marks.link);return true}).run()
    if(inserted)hide(true)
    return inserted
  }
  function chain(){return editor.chain().focus().deleteRange(range)}
  const rows:Option[]=[]
  if(linking){
    const matches=notes.filter(n=>n.id!==current).map(n=>({n,rank:score(n.title,n.board||'',word)}))
      .filter(r=>r.rank>0).sort((a,b)=>b.rank-a.rank)
    for(const {n} of matches.slice(0,6)){
      rows.push({icon:FileText,title:n.title,detail:n.board,choose:()=>insert(n.id,n.title)})
    }
    if(word&&!notes.some(n=>normalize(n.title)===normalize(word))){
      rows.push({icon:FilePlus2,title:t(`إنشاء وربط «${word}»`,`Create and link “${word}”`),detail:t('في نفس الخريطة','On this map'),choose:()=>{
        const id=uid()
        if(insert(id,word))createLink(id,word)
      }})
    }
  }else{
    const commands:[string,string,LucideIcon,string,()=>void][]=[
      ['قائمة مهام','Task list',ListChecks,'todo checklist إنجاز',()=>chain().toggleTaskList().run()],
      ['عنوان رئيسي','Heading 1',Heading1,'h1 title',()=>chain().setHeading({level:1}).run()],
      ['عنوان فرعي','Heading 2',Heading2,'h2',()=>chain().setHeading({level:2}).run()],
      ['قائمة نقطية','Bulleted list',List,'نقاط',()=>chain().toggleBulletList().run()],
      ['قائمة مرقّمة','Numbered list',ListOrdered,'ordered numbers 123 أرقام',()=>chain().toggleOrderedList().run()],
      ['اقتباس','Quote',Quote,'blockquote',()=>chain().toggleBlockquote().run()],
      ['إدراج صورة','Insert image',ImagePlus,'photo',()=>{chain().run();insertImage()}],
      ['فاصل','Divider',SeparatorHorizontal,'line',()=>chain().setHorizontalRule().run()],
      ['ربط بملاحظة','Link to note',Link2,'wiki',()=>chain().insertContent('[[').run()]
    ]
    for(const [ar,en,icon,keywords,choose] of commands){
      if(score(ar,en+' '+keywords,word))rows.push({title:t(ar,en),icon,choose})
    }
  }
  const active=Math.min(index,rows.length-1)
  const visible=!hidden&&rows.length>0
  useLayoutEffect(()=>{
    if(!visible||editor.isDestroyed||!root.current)return
    const menu=root.current
    const dom=editor.view.dom
    function place(){
      if(editor.isDestroyed||!menu.isConnected)return
      const caret=editor.view.coordsAtPos(target.to)
      const scroller=dom.closest('.ne-scroll')?.getBoundingClientRect()
      const host=menu.parentElement!.getBoundingClientRect()
      if(scroller&&(caret.bottom<scroller.top||caret.top>scroller.bottom)){
        hide(true);return
      }
      const below=host.bottom-caret.bottom-18,above=caret.top-host.top-18
      const higher=below<Math.min(300,menu.scrollHeight)&&above>below
      menu.style.maxHeight=Math.max(88,Math.min(360,higher?above:below))+'px'
      const edge=english?caret.left-12:caret.right-menu.offsetWidth+12
      const x=Math.max(8,Math.min(host.width-menu.offsetWidth-8,edge-host.left))
      menu.style.left=x+'px'
      menu.style.top=(higher?caret.top-menu.offsetHeight-7:caret.bottom+6)-host.top+'px'
    }
    function keys(e:KeyboardEvent){
      if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
      if(!['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key))return
      e.preventDefault()
      e.stopPropagation()
      if(e.key==='Escape')hide(true)
      else if(e.key==='Enter')rows[active]?.choose()
      else select((active+rows.length+(e.key==='ArrowUp'?-1:1))%rows.length)
    }
    place()
    const frame=requestAnimationFrame(place)
    dom.setAttribute('aria-controls','ns-inline-results')
    dom.setAttribute('aria-activedescendant','ns-inline-'+active)
    dom.addEventListener('keydown',keys,true)
    window.addEventListener('resize',place)
    const scroll=dom.closest('.ne-scroll')
    scroll?.addEventListener('scroll',place)
    const selected=menu.querySelector<HTMLElement>('[aria-selected=true]')
    if(selected)selected.scrollIntoView({block:'nearest'})
    return()=>{
      cancelAnimationFrame(frame)
      dom.removeAttribute('aria-controls')
      dom.removeAttribute('aria-activedescendant')
      dom.removeEventListener('keydown',keys,true)
      window.removeEventListener('resize',place)
      scroll?.removeEventListener('scroll',place)
    }
  })
  if(!visible)return null
  const label=linking?t('ربط بملاحظة','Link to note'):t('إدراج في الملاحظة','Insert into note')
  return <div className="ns-inline" ref={root} onMouseDown={e=>e.preventDefault()}>
    <div className="ns-inline-label">{label}<kbd dir="ltr">Esc</kbd></div>
    <div id="ns-inline-results" role="listbox" aria-label={label}>
      {rows.map(({title,detail,icon:Icon,choose},i)=>
        <button type="button" tabIndex={-1} role="option" key={i} id={'ns-inline-'+i}
          aria-selected={active===i} onMouseMove={()=>select(i)} onClick={choose}>
          <Icon/><span><bdi>{title}</bdi>{detail&&<small>{detail}</small>}</span>{active===i&&<CornerDownLeft/>}
        </button>)}
    </div>
  </div>
}
