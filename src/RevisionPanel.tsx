import {useEffect,useMemo,useState,type CSSProperties} from 'react'
import {BookOpen,Check,History,RotateCcw,Save,Trash2} from 'lucide-react'
import {Modal} from './ui'
import {clean,forgetVersions,readVersion,remember,versions} from './storage'
import {perNote,sameContent,type RevisionBody,type RevisionInfo} from './historyModel'
import {t,locale} from './i18n.ts'
import './revisions.css'

type Props={
  note:RevisionBody & {id:string}
  close:()=>void
  restore:(body:RevisionBody)=>Promise<void>
}
const time=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
const labels={edit:t('قبل التعديل', 'Before edit'),manual:t('نسخة يدوية', 'Manual save'),restore:t('قبل الاستعادة', 'Before restore')}

function Paper({body}:{body:RevisionBody}){
  const html=useMemo(()=>{
    const el=document.createElement('template')
    el.innerHTML=clean(body.html)
    el.content.querySelectorAll('input').forEach(input=>{input.disabled=true})
    el.content.querySelectorAll('a').forEach(link=>link.removeAttribute('href'))
    return el.innerHTML
  },[body.html])
  return <article className="ns-revision" style={{'--sheet':body.color} as CSSProperties} tabIndex={0}>
    {body.cover&&<img src={body.cover} alt={t('غلاف الملاحظة', 'Note cover')}/>}
    <div>
      <h3 dir="auto">{body.title||t('بدون عنوان', 'Untitled')}</h3>
      <div className="ns-slide-body" dangerouslySetInnerHTML={{__html:html}}/>
    </div>
  </article>
}

export function RevisionPanel({note,close,restore}:Props){
  const [rows,list]=useState<RevisionInfo[]>([])
  const [selected,pick]=useState('')
  const [body,show]=useState<RevisionBody>()
  const [working,setWorking]=useState(true)
  const [message,say]=useState('')
  const [current,compare]=useState(false)
  const [confirm,ask]=useState<'restore'|'erase'>()
  const info=rows.find(v=>v.id===selected)
  const different=body&&!sameContent(body,note)

  async function load(){
    const entries=await versions(note.id)
    list(entries)
    pick(entries[0]?.id||'')
    if(!entries.length)show(undefined)
    compare(false)
  }
  useEffect(()=>{
    void load().catch(()=>say(t('تعذّر عرض السجل المحلي.', 'Could not load local history.'))).finally(()=>setWorking(false))
  },[note.id])
  useEffect(()=>{
    if(!selected)return
    let active=true
    show(undefined)
    void readVersion(note.id,selected).then(value=>{if(active)show(value)}).catch(()=>{if(active)say(t('تعذّر فتح هذه النسخة.', 'Could not open this version.'))})
    return ()=>{active=false}
  },[note.id,selected])
  async function run(action:'save'|'restore'|'erase'){
    if(working)return
    setWorking(true)
    say('')
    try{
      if(action==='save'){
        const added=await remember(note.id,note,'manual')
        await load()
        say(added?t('حُفظت النسخة على هذا الجهاز.', 'Version saved on this device.'):t('أحدث نسخة مطابقة للنص الحالي.', 'The latest version matches this note.'))
      }else if(action==='erase'){
        await forgetVersions(new Set([note.id]))
        await load()
        say(t('مُسح سجل هذه الملاحظة.', 'Note history cleared.'))
      }else if(body&&different){
        await restore(body)
        close()
      }
    }catch(e){
      say(e instanceof RangeError?t('حجم الملاحظة أكبر من مساحة السجل. المحتوى الحالي لم يتغير.', 'This note exceeds the space available for history. Your current note is unchanged.'):t('تعذّر إتمام العملية. لم يُستبدل النص الحالي.', 'The operation failed. Your current note is unchanged.'))
    }finally{setWorking(false);ask(undefined)}
  }
  return <Modal title={t('سجلّ الملاحظة', 'Note history')} close={()=>{if(!working)close()}} wide>
    <div className="ns-history" aria-busy={working}>
      <aside>
        <button className="secondary" disabled={working||!!confirm} onClick={()=>run('save')}><Save size={16}/>{t('حفظ نسخة الآن', 'Save version now')}</button>
        <div className="ns-versions">
          {rows.map(v=><button key={v.id} disabled={working||!!confirm} aria-pressed={v.id===selected}
            onClick={()=>{pick(v.id);compare(false);say('')}}>
            {v.reason==='manual'?<BookOpen/>:<History/>}
            <span>{labels[v.reason]}<small>{time.format(v.at)}</small></span>
          </button>)}
          {!working&&!rows.length&&<p>{t('تظهر نسخة تلقائية عندما تبدأ بتعديل ملاحظة موجودة.', 'An automatic version appears when you edit an existing note.')}</p>}
        </div>
        <p>{t(`يُحتفظ بآخر ${perNote} نسخة بحد أقصى، حسب المساحة. السجل محلي ولا يُضاف لملف النسخ الاحتياطي.`,
          `Up to ${perNote} versions are kept, space permitting. History stays on this device and is excluded from backups.`)}</p>
        {!!rows.length&&<button className="ns-clear-versions" disabled={working||!!confirm} onClick={()=>ask('erase')}><Trash2 size={15}/>{t('مسح السجل', 'Clear history')}</button>}
      </aside>
      <section>
        <div className="ns-revision-head">
          {info?<><button aria-pressed={!current} disabled={!!confirm} onClick={()=>compare(false)}>{t('النسخة المختارة', 'Selected version')}</button>
            <button aria-pressed={current} disabled={!!confirm} onClick={()=>compare(true)}>{t('الحالية', 'Current')}</button></>:<strong>{t('الملاحظة الحالية', 'Current note')}</strong>}
          <span>{current||!info?t('الآن', 'Now'):time.format(info.at)}</span>
        </div>
        {(body||current||!info)?<Paper key={current?'now':selected} body={current||!info?note:body!}/>:<div className="ns-reading">{t('جارٍ العرض…', 'Loading…')}</div>}
        {confirm?<div className="ns-revision-confirm">
          <p>{confirm==='restore'?t('استبدال محتوى الملاحظة بالنسخة المختارة؟ سنحفظ النسخة الحالية أولًا.', 'Replace this note with the selected version? We’ll save the current version first.'):t('مسح كل نسخ هذه الملاحظة نهائيًا؟ سيبقى المحتوى الحالي كما هو.', 'Permanently clear all saved versions of this note? Your current note will stay unchanged.')}</p>
          <button className="secondary" disabled={working} onClick={()=>ask(undefined)}>{t('إلغاء', 'Cancel')}</button>
          <button className={'primary'+(confirm==='erase'?' destructive':'')} disabled={working} onClick={()=>run(confirm)}>
            {confirm==='restore'?t('تأكيد الاستعادة', 'Confirm restore'):t('تأكيد المسح', 'Confirm clear')}</button>
        </div>:<div className="ns-revision-footer">
          <span role="status">{message||(body&&!different?<><Check size={15}/> {t('مطابقة للحالية', 'Matches current note')}</>:'')}</span>
          <button className="primary" disabled={working||!different||current} onClick={()=>ask('restore')}><RotateCcw size={16}/>{t('استعادة النسخة', 'Restore version')}</button>
        </div>}
      </section>
    </div>
  </Modal>
}
