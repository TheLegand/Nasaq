import {t} from './i18n.ts'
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
  return <Modal title={t('تصدير الجولة','Export tour')} close={()=>{if(!busy)close()}} wide>
    <div className="ns-export" aria-busy={busy}>
      <label>{t('عنوان العرض','Presentation title')}<input value={title} onChange={e=>rename(e.target.value)} dir="auto" maxLength={100} disabled={busy}/></label>
      <div><span>{t('البطاقات المضمّنة','Included cards')} <bdi dir="ltr">{sharing.size} / {slides.length}</bdi></span>
        <button disabled={busy} onClick={()=>choose(sharing.size===slides.length?new Set():new Set(slides.map(n=>n.id)))}>
          {sharing.size===slides.length?t('إلغاء التحديد','Deselect all'):t('تحديد الكل','Select all')}</button>
      </div>
      <fieldset disabled={busy} aria-label={t('محتوى العرض','Presentation content')}>
        {slides.map(({id,data:n})=><label key={id}>
          <input type="checkbox" checked={sharing.has(id)} onChange={e=>{
            const changed=new Set(sharing)
            if(e.target.checked)changed.add(id)
            else changed.delete(id)
            choose(changed)
          }}/>
          {n.cover?<img src={n.cover} alt=""/>:<i style={{background:n.color}}><FileText size={16}/></i>}
          <bdi>{n.title||t('بدون عنوان','Untitled')}</bdi>
        </label>)}
      </fieldset>
      <p>{t('ملف HTML يُفتح في المتصفّح بدون إنترنت. يشمل النص الكامل والصور للبطاقات المحدّدة فقط. لا يشمل السجلّ أو المنبّهات أو بيانات التقويم.','This offline HTML file includes all text and images on the selected cards. Revision history, alarms and calendar entries stay private.')}</p>
      {failed&&<p role="alert">{t('تعذّر تجهيز الملف. راجع الصور أو اختر بطاقات أقل.','Could not create the file. Check the images or select fewer cards.')}</p>}
      <footer>
        <button className="secondary" disabled={busy} onClick={close}>{t('إلغاء','Cancel')}</button>
        <button className="primary" disabled={busy||!sharing.size||!title.trim()} onClick={save}>
          <Download size={17}/>{busy?t('جارٍ التجهيز…','Preparing…'):t('حفظ العرض','Save presentation')}</button>
      </footer>
    </div>
  </Modal>
}
