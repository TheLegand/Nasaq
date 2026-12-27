import {useState} from 'react'
import {Download,FileText} from 'lucide-react'
import {Modal} from './ui'
import type {Tile} from './model'
import {downloadOffline,presentation} from './portable'

export function ExportTour({name,slides,close}:{name:string,slides:Tile[],close:()=>void}){
  const [title,rename]=useState(name)
  const [sharing,choose]=useState(()=>new Set(slides.map(n=>n.id)))
  const [busy,working]=useState(false)
  const [failed,report]=useState(false)
  async function save(){
    if(!title.trim()||busy||!sharing.size)return
    working(true);report(false)
    try{
      const result=await presentation(title.trim(),slides.filter(n=>sharing.has(n.id)))
      downloadOffline(result,title.trim())
      close()
    }catch{report(true)}
    finally{working(false)}
  }
  return <Modal title="تصدير الجولة" close={()=>{if(!busy)close()}} wide>
    <div className="ns-export" aria-busy={busy}>
      <label>عنوان العرض<input value={title} onChange={e=>rename(e.target.value)} dir="auto" maxLength={100} disabled={busy}/></label>
      <div><span>البطاقات المضمّنة <bdi dir="ltr">{sharing.size} / {slides.length}</bdi></span>
        <button disabled={busy} onClick={()=>choose(sharing.size===slides.length?new Set():new Set(slides.map(n=>n.id)))}>
          {sharing.size===slides.length?'إلغاء التحديد':'تحديد الكل'}</button>
      </div>
      <fieldset disabled={busy} aria-label="محتوى العرض">
        {slides.map(({id,data:n})=><label key={id}>
          <input type="checkbox" checked={sharing.has(id)} onChange={e=>{
            const changed=new Set(sharing)
            if(e.target.checked)changed.add(id)
            else changed.delete(id)
            choose(changed)
          }}/>
          {n.cover?<img src={n.cover} alt=""/>:<i style={{background:n.color}}><FileText size={16}/></i>}
          <bdi>{n.title||'بدون عنوان'}</bdi>
        </label>)}
      </fieldset>
      <p>ملف HTML يُفتح في المتصفّح بدون إنترنت. يشمل النص الكامل والصور للبطاقات المحدّدة فقط. لا يشمل السجلّ أو المنبّهات أو بيانات التقويم.</p>
      {failed&&<p role="alert">تعذّر تجهيز الملف. راجع الصور أو اختر بطاقات أقل.</p>}
      <footer>
        <button className="secondary" disabled={busy} onClick={close}>إلغاء</button>
        <button className="primary" disabled={busy||!sharing.size||!title.trim()} onClick={save}>
          <Download size={17}/>{busy?'جارٍ التجهيز…':'حفظ العرض'}</button>
      </footer>
    </div>
  </Modal>
}
