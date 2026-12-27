import {t,language,dir} from './i18n.ts'
import {clean} from './storage'
import {download} from './images'
import type {Tile} from './model'
import pageStyle from './portable.css?inline'

// The exported presentation is static: navigation only needs local anchors.
// Original board and note identifiers are never used as exported fragment IDs.
export function standaloneDocument(title:string,css:string){
  const doc=document.implementation.createHTMLDocument(title)
  doc.documentElement.lang=language
  doc.documentElement.dir=dir
  const meta=(name:string,value:string)=>{
    const tag=doc.createElement('meta')
    tag.setAttribute(name,value)
    return tag
  }
  const policy=meta('http-equiv','Content-Security-Policy')
  policy.content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"
  const viewport=meta('name','viewport')
  viewport.content='width=device-width, initial-scale=1'
  const style=doc.createElement('style')
  style.textContent=css
  doc.head.prepend(meta('charset','utf-8'),policy,viewport)
  doc.head.append(style)
  return doc
}

function dataURL(blob:Blob):Promise<string>{
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(String(r.result))
    r.onerror=()=>reject(r.error)
    r.readAsDataURL(blob)
  })
}
export async function finishPage(doc:Document){
  const embedded=new Map<string,string>()
  for(const img of doc.querySelectorAll('img')){
    const src=img.getAttribute('src')||''
    if(/^data:image\/(png|gif|webp|jpeg);base64,/i.test(src))continue
    if(!/^\.\/(kyoto|fuji)\.webp$/.test(src)){img.remove();continue}
    if(!embedded.has(src)){
      const result=await fetch(src)
      if(!result.ok)throw Error('Could not embed image')
      embedded.set(src,await dataURL(new Blob([await result.arrayBuffer()],{type:'image/webp'})))
    }
    img.src=embedded.get(src)!
  }
  return '<!doctype html>\n'+doc.documentElement.outerHTML
}
export function downloadOffline(html:string,name:string){
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
  const safe=name.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'-').trim().slice(0,90)
  download(url,(safe||t('جولة','Tour'))+'.html')
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export async function presentation(title:string,slides:Tile[]){
  if(!slides.length)throw Error('Select slides')
  const doc=standaloneDocument(title,pageStyle)
  function tag<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,name:K,text?:string){
    const node=doc.createElement(name)
    if(text!==undefined)node.textContent=text
    parent.append(node)
    return node
  }
  const keys=new Map(slides.map((slide,index)=>[slide.id,'page-'+(index+1)]))
  const bar=tag(doc.body,'header')
  tag(bar,'strong',title).dir='auto'
  tag(bar,'span',t('صُنع في نَسَق','Made with Nasaq'))
  const layout=tag(doc.body,'div')
  layout.className='layout'
  const index=tag(layout,'nav')
  index.setAttribute('aria-label',t('فهرس العرض','Presentation outline'))
  const main=tag(layout,'main')
  const glow=tag(doc.head,'style')
  slides.forEach(({data:card},i)=>{
    const number=i+1,heading=card.title||t('بدون عنوان','Untitled')
    const item=tag(index,'a')
    item.title=heading
    item.setAttribute('href','#page-'+number)
    tag(item,'small',String(number).padStart(2,'0'))
    tag(item,'bdi',heading)
    glow.textContent+='body:has(#page-'+number+':target) nav a:nth-child('+number+'){background:#393452;color:white}'
    const slide=tag(main,'section')
    slide.id='page-'+number
    slide.tabIndex=-1
    const article=tag(slide,'article')
    article.style.backgroundColor=card.color
    if(card.cover){
      const cover=tag(article,'img')
      cover.alt=''
      cover.className=card.kind==='photo'?'photo':'cover'
      cover.src=card.cover
    }
    const copy=tag(article,'div')
    const caption=tag(copy,'small',title+' · ')
    tag(caption,'bdi',number+' / '+slides.length).dir='ltr'
    tag(copy,'h1',heading).dir='auto'
    const rich=tag(copy,'div')
    rich.className='content'
    rich.dir='auto'
    rich.innerHTML=clean(card.html)
    // A linked title remains text when its destination is outside this selection.
    // Do not copy arbitrary data attributes or links from a backup to the export.
    rich.querySelectorAll('*').forEach(el=>{
      for(const attr of Array.from(el.attributes)){
        if(!['style','dir','checked','width','height','start','type','data-type','data-checked'].includes(attr.name)
          &&!(attr.name==='src'&&el.tagName==='IMG')&&!(attr.name==='href'&&el.tagName==='A'))el.removeAttribute(attr.name)
      }
    })
    rich.querySelectorAll('a').forEach(a=>{
      const href=a.getAttribute('href')||''
      const dest=href.startsWith('#note-')&&keys.get(href.slice(6))
      if(dest)a.setAttribute('href','#'+dest)
      else a.replaceWith(...a.childNodes)
    })
    rich.querySelectorAll('input').forEach(input=>{input.disabled=true})
    const footer=tag(slide,'footer')
    if(i>0)tag(footer,'a',t('السابق','Previous')).setAttribute('href','#page-'+i)
    tag(footer,'bdi',number+' / '+slides.length).dir='ltr'
    if(slides.length>1){
      const last=number===slides.length
      tag(footer,'a',last?t('العودة للبداية','Back to start'):t('التالي','Next')).setAttribute('href',last?'#page-1':'#page-'+(number+1))
    }
  })
  return finishPage(doc)
}
