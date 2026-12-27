import {locale,t} from './i18n.ts'
import {board, tile, uid, type Space,type Card,type Board,type Tile} from './model'
import {clean} from './storage'
import {asDate} from './calendarModel'
import {normalize,simpleText} from './studioModel'

export type NoteRef={n:Tile,b:Board}
type TaskLine={index:number,text:string,done:boolean}
type Contents={text:string,titleKey:string,textKey:string,links:string[],lines:TaskLine[]}
export type Task=TaskLine & {source:NoteRef}
export type Relation={source:NoteRef, incoming:boolean,outgoing:boolean, wire?:string}
const cache=new WeakMap<Card,Contents>()
const items='li[data-type="taskItem"]'
const todayFormat=new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
function template(html:string){
  const el=document.createElement('template')
  el.innerHTML=clean(html)
  return el
}

// Dragging and moving a tile don't change its HTML. Indexes follow immutable card data
// and disappear once the matching undo entry and card have been released.
export function contents(card:Card):Contents{
  const prev=cache.get(card)
  if(prev)return prev
  const text=simpleText(card.html)
  if(text!==undefined){
    const simple={text,titleKey:normalize(card.title),textKey:normalize(text),links:[],lines:[]}
    cache.set(card,simple)
    return simple
  }
  const {content}=template(card.html)
  const links=new Set<string>()
  content.querySelectorAll('a[href^="#note-"]').forEach(a=>links.add(a.getAttribute('href')!.slice(6)))
  content.querySelectorAll('p,li,br,h1,h2,h3,h4,h5,h6,blockquote').forEach(el=>el.after(' '))
  const lines:TaskLine[]=[]
  content.querySelectorAll<HTMLElement>(items).forEach((el,index)=>{
    const task=el.cloneNode(true) as HTMLElement
    task.querySelectorAll('ul,ol').forEach(list=>list.remove())
    const text=task.textContent?.replace(/\s+/g,' ').trim()
    if(text)lines.push({index,text,done:el.dataset.checked==='true'})
  })
  const body=(content.textContent||'').replace(/\s+/g,' ').trim()
  const result={text:body,titleKey:normalize(card.title),textKey:normalize(body),links:[...links],lines}
  cache.set(card,result)
  return result
}

export function setTask(card:Card,line:TaskLine,done:boolean){
  const doc=template(card.html)
  const item=doc.content.querySelectorAll<HTMLElement>(items)[line.index]
  if(!item||!contents(card).lines.some(l=>l.index===line.index&&l.text===line.text))return null
  item.dataset.checked=String(done)
  item.querySelector('input')?.toggleAttribute('checked',done)
  return doc.innerHTML
}

export function connections(id:string,notes:NoteRef[]) {
  const selected=notes.find(i=>i.n.id===id)
  if(!selected)return []
  const from=new Set(contents(selected.n.data).links)
  const wires=new Map<string,string>()
  for(const edge of selected.b.edges){
    if(edge.source===id||edge.target===id){
      wires.set(edge.source===id?edge.target:edge.source,edge.data?.text||'')
    }
  }
  const related:Relation[]=[]
  for(const source of notes){
    if(source.n.id===id)continue
    const incoming=source.n.data.html.includes('#note-')&&contents(source.n.data).links.includes(id)
    const outgoing=from.has(source.n.id)
    const wire=wires.get(source.n.id)
    if(incoming||outgoing||wire!==undefined)related.push({source,incoming,outgoing,wire})
  }
  return related
}

export function dailyNote(boards:Board[],day:string){
  for(const b of boards){
    if(b.removed)continue
    const n=b.nodes.find(n=>!n.data.removed&&n.data.journalDay===day)
    if(n)return {n,b}
  }
}

export function escapeText(text:string){
  const el=document.createElement('span')
  el.textContent=text
  return el.innerHTML
}
function taskHtml(text:string){
  if(!text)return ''
  return '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>'+escapeText(text)+'</p></div></li></ul>'
}

function position(b:Board,width:number,height:number){
  const taken=b.nodes.filter(n=>!n.data.removed)
  if(!taken.length)return {x:0,y:0}
  // Give the journal a compact reading order, preserving any manual layout changes.
  const minY=Math.min(...taken.map(n=>n.position.y))
  const right=Math.max(...taken.map(n=>n.position.x+(n.width||0)))
  for(let row=0;row<Math.min(taken.length+1,100);row++){
    for(let col=0;col<3;col++){
      const x=right-width-col*(width+38),y=minY+row*(height+38)
      if(!taken.some(n=>n.position.x<x+width+16&&n.position.x+n.width!>x-16&&n.position.y<y+height+16&&n.position.y+n.height!>y-16))return {x,y}
    }
  }
  return {x:right+42,y:minY}
}

export function putCard(boards:Board[],b:Board,data:Partial<Card>,id:string=uid()){
  const w=270,h=188
  const {x,y}=position(b,w,h)
  const n=tile(id,x,y,w,h,data)
  const added={...b,nodes:[...b.nodes,n]}
  return {id:n.id,boardId:b.id,boards:boards.some(m=>m.id===b.id)?boards.map(m=>m.id===b.id?added:m):[...boards,added]}
}

export function writeJournal(space:Space,day:string,task=''){
  const existing=dailyNote(space.boards,day)
  if(existing){
    const {b,n}=existing
    if(!task)return {id:n.id,boardId:b.id,boards:space.boards}
    const doc=template(n.data.html)
    const last=doc.content.lastElementChild
    if(last?.matches('ul[data-type="taskList"]')){
      const additional=template(taskHtml(task))
      last.append(additional.content.querySelector(items)!)
    }else doc.content.append(template(taskHtml(task)).content)
    const data={...n.data,html:doc.innerHTML,updated:Date.now()}
    const boards=space.boards.map(item=>item!==b?item:{...b,nodes:b.nodes.map(node=>node.id===n.id?{...node,data}:node)})
    return {boards,id:n.id,boardId:b.id}
  }
  const journal=space.boards.find(b=>b.journal&&!b.removed)??{...board(t('اليوميّات','Daily notes'),'book'),journal:true}
  return putCard(space.boards,journal,{title:todayFormat.format(asDate(day)),icon:'book',journalDay:day,color:'#eee9ff',html:taskHtml(task)})
}
