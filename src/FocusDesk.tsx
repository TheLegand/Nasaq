import {t} from './i18n.ts'
import {useEffect,useState,useRef} from 'react'
import {createPortal} from 'react-dom'
import {Check, FileText, Pause, Play, Square, Timer, Volume2} from 'lucide-react'
import {Modal} from './ui'
import {clockFace,pauseSession,remaining,resumeSession,startSession,validSession,type Session} from './focusModel'
import type {NoteRef} from './knowledge'

const storage='nasaq-active-focus-v1'
function stored():Session|null{
  try{const value=JSON.parse(localStorage.getItem(storage)||'null');return validSession(value)?value:null}catch{return null}
}
function ping(){
  try{
    const ctx=new AudioContext()
    for(const [i,hz] of [392,493.88,587.33].entries()){
      const osc=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+i*.24
      osc.type='sine';osc.frequency.value=hz
      v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(.065,t+.08);v.gain.exponentialRampToValueAtTime(.0001,t+1.6)
      osc.connect(v);v.connect(ctx.destination);osc.start(t);osc.stop(t+1.7)
    }
    setTimeout(()=>{void ctx.close()},2600)
  }catch{/* The visible completion control remains usable without an audio device. */}
}

type Props={notes:NoteRef[],request?:{id:string},handled:()=>void,open:(id:string)=>void,notify:(s:string)=>void,ringing:boolean,editorSlot:HTMLElement|null}
export function FocusDesk({notes,request,handled,open,notify,ringing,editorSlot}:Props){
  const [session,setSession]=useState(stored)
  const [now,tick]=useState(Date.now)
  const [visible,show]=useState(false)
  const [duration,change]=useState('25')
  const [sound,chime]=useState(true)
  const [chosen,select]=useState('')
  const [confirm,ask]=useState(false)
  const born=useRef(Date.now())
  const alerted=useRef(false)
  const ms=session?remaining(session,now):0
  const done=!!session&&!ms
  const paused=!!session?.paused
  const active=session?.noteId||chosen
  const name=notes.find(i=>i.n.id===active)?.n.data.title
  const invalid=!Number.isInteger(+duration)||+duration<1||+duration>180
  function update(s:Session|null){
    setSession(s);tick(Date.now());ask(false)
    try{
      if(s)localStorage.setItem(storage,JSON.stringify(s))
      else localStorage.removeItem(storage)
    }catch{notify(t('الجلسة تعمل حتى تغلق البرنامج. تعذّر حفظ المؤقّت على الجهاز.', 'The timer will run until you close the app. It could not be saved on this device.'))}
  }
  function dismiss(){show(false);ask(false)}
  useEffect(()=>{
    if(request){select(request.id);show(true);ask(false);handled()}
  },[request,handled])
  useEffect(()=>{
    if(!session?.until)return
    function refresh(){tick(Date.now())}
    const id=window.setInterval(refresh,500)
    window.addEventListener('focus',refresh)
    return()=>{window.clearInterval(id);window.removeEventListener('focus',refresh)}
  },[session?.until])
  useEffect(()=>{
    if(!session||!done||!session.until||alerted.current)return
    alerted.current=true
    if(session.until>=born.current&&now-session.until<60000){
      notify(t('اكتملت جلسة التركيز. وقت استراحة قصيرة.', 'Focus session complete. Time for a short break.'))
      if(!ringing){
        if(session.chime)ping()
        window.nasaq?.ring(t('اكتملت جلسة التركيز', 'Focus session complete'))
      }
    }
    update({...session,until:0})
  },[session,done,now,ringing])
  function launch(){
    if(invalid)return
    alerted.current=false
    update(startSession(+duration,chosen,Date.now(),sound))
    dismiss()
  }

  const dock=(label:string)=>
    <button type="button" className={'ns-focus-dock'+(session?' has-session':'')} onClick={()=>{show(true);if(!session)select('')}} title={label} aria-label={label}>
      {done?<Check size={17}/>:paused?<Pause size={16}/>:<Timer size={18}/>}
      {session&&<bdi dir="ltr">{done?t('تمّت', 'Done'):clockFace(ms)}</bdi>}
    </button>
  return <>
    {dock(t('جلسة تركيز', 'Focus session'))}
    {editorSlot&&session&&createPortal(dock(t('مؤقت جلسة التركيز', 'Focus timer')),editorSlot)}
    {visible&&<Modal title={t('جلسة تركيز', 'Focus session')} close={dismiss}>
      <div className="ns-focus-dialog">
        {session?<div className="ns-session-state">
          <div className="ns-clock"><strong dir="ltr" role="timer">{clockFace(ms)}</strong>
            <span>{done?t('اكتملت الجلسة', 'Session complete'):paused?t('متوقفة مؤقتًا', 'Paused'):t('وقت متبقٍ', 'Time remaining')}</span></div>
          <progress value={session.minutes*60000-ms} max={session.minutes*60000} aria-label={t('تقدّم الجلسة', 'Session progress')}/>
          {session.noteId&&name&&<button className="ns-linked" onClick={()=>{dismiss();open(session.noteId)}}><FileText size={17}/>{name}</button>}
        </div>:<>
          <div className="ns-clock"><strong dir="ltr">{invalid?'–':clockFace(+duration*60000)}</strong><span>{t('دقيقة تركيز', 'Focus time')}</span></div>
          <div className="ns-filters ns-presets">{[10,25,45,60].map(m=><button key={m} aria-pressed={+duration===m} onClick={()=>change(String(m))}>{m} {t('د','min')}</button>)}</div>
          <label>{t('مدة مخصّصة بالدقائق', 'Custom duration in minutes')}<input type="number" min="1" max="180" value={duration} onChange={e=>change(e.target.value)} /></label>
          <label>{t('الملاحظة', 'Note')}<select value={chosen} onChange={e=>select(e.target.value)}><option value="">{t('بدون ملاحظة', 'No note')}</option>{notes.filter(i=>i.n.data.kind==='note').map(({n})=><option value={n.id} key={n.id}>{n.data.title||t('بدون عنوان', 'Untitled')}</option>)}</select></label>
          <label className="ns-tick"><Volume2 size={16}/>{t('نغمة هادئة عند الانتهاء','Play a soft chime at the end')}<input type="checkbox" checked={sound} onChange={e=>chime(e.target.checked)}/></label>
          {invalid&&<small role="alert">{t('اختر عدد دقائق صحيحًا بين 1 و180.', 'Enter a whole number of minutes from 1 to 180.')}</small>}
        </>}
        {confirm?<><p>{t('إنهاء الجلسة قبل انتهاء الوقت؟', 'End this session early?')}</p><div className="modal-actions"><button className="secondary danger" onClick={()=>{update(null);dismiss()}}>{t('نعم، إنهاء', 'Yes, end session')}</button><button className="secondary" onClick={()=>ask(false)}>{t('إلغاء', 'Cancel')}</button></div></>:
          <div className="modal-actions">
            {!session?<button className="primary" disabled={invalid} onClick={launch}><Play/>{t('ابدأ الجلسة', 'Start session')}</button>:
              done?<><button className="primary" onClick={()=>{select(session.noteId);change(String(session.minutes));update(null)}}>{t('جلسة جديدة', 'New session')}</button><button className="secondary" onClick={()=>{update(null);dismiss()}}>{t('تم', 'Done')}</button></>:
              <><button className="primary" onClick={()=>update(paused?resumeSession(session,Date.now()):pauseSession(session,Date.now()))}>{paused?<Play/>:<Pause/>}{paused?t('استئناف', 'Resume'):t('إيقاف مؤقت', 'Pause')}</button>
              <button className="secondary" onClick={()=>ask(true)}><Square/>{t('إنهاء الجلسة', 'End session')}</button></>}
          </div>}
        {!session&&<small>{t('اترك نَسَق يعمل في الخلفية ليصلك التنبيه في وقته.', 'Keep Nasaq running in the background to hear the alert on time.')}</small>}
      </div>
    </Modal>}
  </>
}
