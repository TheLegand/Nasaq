import {useEffect,useMemo,useState,type CSSProperties} from 'react'
import {BookOpen,Check,History,RotateCcw,Save,Trash2} from 'lucide-react'
import {Modal} from './ui'
import {clean,forgetVersions,readVersion,remember,versions} from './storage'
import {perNote,sameContent,type RevisionBody,type RevisionInfo} from './historyModel'
import './revisions.css'

type Props={
  note:RevisionBody & {id:string}
  close:()=>void
  restore:(body:RevisionBody)=>Promise<void>
}
const time=new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})
const labels={edit:'قبل التعديل',manual:'نسخة يدوية',restore:'قبل الاستعادة'}

function Paper({body}:{body:RevisionBody}){
  const html=useMemo(()=>{
    const el=document.createElement('template')
    el.innerHTML=clean(body.html)
    el.content.querySelectorAll('input').forEach(input=>{input.disabled=true})
    el.content.querySelectorAll('a').forEach(link=>link.removeAttribute('href'))
    return el.innerHTML
  },[body.html])
  return <article className="ns-revision" style={{'--sheet':body.color} as CSSProperties} tabIndex={0}>
    {body.cover&&<img src={body.cover} alt="غلاف الملاحظة"/>}
    <div>
      <h3 dir="auto">{body.title||'بدون عنوان'}</h3>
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
    void load().catch(()=>say('تعذّر عرض السجل المحلي.')).finally(()=>setWorking(false))
  },[note.id])
  useEffect(()=>{
    if(!selected)return
    let active=true
    show(undefined)
    void readVersion(note.id,selected).then(value=>{if(active)show(value)}).catch(()=>{if(active)say('تعذّر فتح هذه النسخة.')})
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
        say(added?'حُفظت النسخة على هذا الجهاز.':'أحدث نسخة مطابقة للنص الحالي.')
      }else if(action==='erase'){
        await forgetVersions(new Set([note.id]))
        await load()
        say('مُسح سجل هذه الملاحظة.')
      }else if(body&&different){
        await restore(body)
        close()
      }
    }catch(e){
      say(e instanceof RangeError?'حجم الملاحظة أكبر من مساحة السجل. المحتوى الحالي لم يتغير.':'تعذّر إتمام العملية. لم يُستبدل النص الحالي.')
    }finally{setWorking(false);ask(undefined)}
  }
  return <Modal title="سجلّ الملاحظة" close={()=>{if(!working)close()}} wide>
    <div className="ns-history" aria-busy={working}>
      <aside>
        <button className="secondary" disabled={working||!!confirm} onClick={()=>run('save')}><Save size={16}/>حفظ نسخة الآن</button>
        <div className="ns-versions">
          {rows.map(v=><button key={v.id} disabled={working||!!confirm} aria-pressed={v.id===selected}
            onClick={()=>{pick(v.id);compare(false);say('')}}>
            {v.reason==='manual'?<BookOpen/>:<History/>}
            <span>{labels[v.reason]}<small>{time.format(v.at)}</small></span>
          </button>)}
          {!working&&!rows.length&&<p>تظهر نسخة تلقائية عندما تبدأ بتعديل ملاحظة موجودة.</p>}
        </div>
        <p>يُحتفظ بآخر {perNote} نسخة بحد أقصى، حسب المساحة. السجل محلي ولا يُضاف لملف النسخ الاحتياطي.</p>
        {!!rows.length&&<button className="ns-clear-versions" disabled={working||!!confirm} onClick={()=>ask('erase')}><Trash2 size={15}/>مسح السجل</button>}
      </aside>
      <section>
        <div className="ns-revision-head">
          {info?<><button aria-pressed={!current} disabled={!!confirm} onClick={()=>compare(false)}>النسخة المختارة</button>
            <button aria-pressed={current} disabled={!!confirm} onClick={()=>compare(true)}>الحالية</button></>:<strong>الملاحظة الحالية</strong>}
          <span>{current||!info?'الآن':time.format(info.at)}</span>
        </div>
        {(body||current||!info)?<Paper key={current?'now':selected} body={current||!info?note:body!}/>:<div className="ns-reading">جارٍ العرض…</div>}
        {confirm?<div className="ns-revision-confirm">
          <p>{confirm==='restore'?'استبدال محتوى الملاحظة بالنسخة المختارة؟ سنحفظ النسخة الحالية أولًا.':'مسح كل نسخ هذه الملاحظة نهائيًا؟ سيبقى المحتوى الحالي كما هو.'}</p>
          <button className="secondary" disabled={working} onClick={()=>ask(undefined)}>إلغاء</button>
          <button className={'primary'+(confirm==='erase'?' destructive':'')} disabled={working} onClick={()=>run(confirm)}>
            {confirm==='restore'?'تأكيد الاستعادة':'تأكيد المسح'}</button>
        </div>:<div className="ns-revision-footer">
          <span role="status">{message||(body&&!different?<><Check size={15}/> مطابقة للحالية</>:'')}</span>
          <button className="primary" disabled={working||!different||current} onClick={()=>ask('restore')}><RotateCcw size={16}/>استعادة النسخة</button>
        </div>}
      </section>
    </div>
  </Modal>
}
