import Dexie, {type Table} from 'dexie'
import DOMPurify from 'dompurify'
import {isCalendar} from './calendarModel'
import {isAlarm} from './alarmModel'
import {shapes, type Space} from './model'

const db = new Dexie('Nasaq')
db.version(1).stores({spaces:'id'})
const spaces:Table<{id:string,space:Space},string> = db.table('spaces')
export async function load(){return (await spaces.get('personal'))?.space}
export function save(state:Space){
  const boards=state.boards.map(b=>({...b,nodes:b.nodes.map(({id,type,width,height,position,data})=>({id,type,width,height,position,data})),edges:b.edges.map(({selected,...edge})=>edge)}))
  return spaces.put({id:'personal',space:{...state,boards}})
}

const safeMedia = /^(?:data:image\/(?:png|jpeg|gif|webp);base64,[a-zA-Z0-9+/=]+|\.\/(?:fuji|kyoto)\.webp)$/
DOMPurify.addHook('afterSanitizeAttributes', el=>{
  if(el.hasAttribute('style')){
    const styles = el.getAttribute('style')!.split(';').filter(s=>/^\s*(?:color|background-color|text-align|font-size)\s*:\s*[\w. ,#%()-]+$/i.test(s)&&!s.includes('url'))
    el.setAttribute('style',styles.join(';'))
  }
  if(el.nodeName==='A'){
    if(!/^(https?:\/\/|#note-[\w-]+$)/i.test(el.getAttribute('href')||'')) el.removeAttribute('href')
    el.setAttribute('rel','noopener noreferrer')
    el.setAttribute('target','_blank')
  }
  if(el.nodeName==='IMG'&&!safeMedia.test(el.getAttribute('src')||'')) el.removeAttribute('src')
  if(el.nodeName==='INPUT') el.setAttribute('type','checkbox')
})
export function clean(html:string){
  return DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','br','a','img','strong','em','b','i','u','s','sup','sub','ol','ul','li','mark','code','pre','blockquote','hr','span','div','label','input','h1','h2','h3','h4','h5','h6'],ALLOWED_ATTR:['href','style','title','src','alt','dir','type','checked','start','width','height']})
}
export function plain(html:string){
  const div=document.createElement('div')
  div.innerHTML=clean(html)
  div.querySelectorAll('p,li,br,h1,h2,h3,blockquote').forEach(el=>el.after(' '))
  return (div.textContent||'').replace(/\s+/g,' ').trim()
}
export function parseBackup(json:string):Space {
  const v:Space=JSON.parse(json)
  const valid=(ok:unknown)=>{if(!ok)throw Error('invalid')}
  const str=(value:unknown)=>typeof value==='string'
  const col=(color:unknown)=>str(color)&&/^#[0-9a-f]{6}$/i.test(String(color))
  const ids=new Set<string>()
  const idOk=(id:string)=>{valid(str(id)&&/^[\w-]+$/.test(id)&&!ids.has(id)); ids.add(id)}
  valid(v.version===1 && col(v.accent) && typeof v.tray==='boolean' && isCalendar(v.calendar) && Array.isArray(v.alarms)&&v.alarms.every(isAlarm))
  valid(Array.isArray(v.boards)&&v.boards.some(b=>b.id===v.active&&!b.removed))
  for(const a of v.alarms)idOk(a.id)
  for(const b of v.boards){
    idOk(b.id)
    valid(str(b.title)&&str(b.icon)&&['grid','dots','plain'].includes(b.bg)&&(!b.paper||col(b.paper)))
    b.nodes=b.nodes.map(({id,type,position,width,height,data:d})=>{
      idOk(id)
      valid(type==='tile'&&[position.x,position.y,width,height,d.updated].every(Number.isFinite))
      valid(width!>0&&height!>0&&width!<=20000&&height!<=20000&&col(d.color)&&(!d.ink||col(d.ink)))
      valid(['note','shape','text','drawing','plane','photo'].includes(d.kind)&&str(d.title)&&str(d.html)&&(!d.cover||safeMedia.test(d.cover)))
      valid((!d.shape||shapes.includes(d.shape))&&(!d.icon||str(d.icon))&&(d.locked===undefined||typeof d.locked==='boolean'))
      for (const key of ['size','stroke','rotate','removed'] as const) valid(d[key]===undefined||Number.isFinite(d[key]))
      valid(!d.drawing||str(d.drawing)&&/^[\d., -]+$/.test(d.drawing))
      valid(!d.box||str(d.box)&&/^[\d. -]+$/.test(d.box))
      return {id,type,position:{x:position.x,y:position.y},width,height,data:{...d,html:clean(d.html)}}
    })
    b.edges=b.edges.map(({id,type,source,target,sourceHandle,targetHandle,data})=>{
      idOk(id)
      valid(type==='wire'&&col(data?.color)&&b.nodes.some(n=>n.id===source)&&b.nodes.some(n=>n.id===target))
      valid(data?.arrow===undefined||typeof data.arrow==='boolean')
      valid((!sourceHandle||str(sourceHandle))&&(!targetHandle||str(targetHandle))&&(!data?.text||str(data.text)))
      return {id,type,source,target,sourceHandle,targetHandle,data}
    })
  }
  return v
}
