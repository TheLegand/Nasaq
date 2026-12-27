import {useState,useEffect,type ReactNode} from 'react'
import {Sun,Moon,Monitor,Palette,Power,ShieldCheck,ArrowDownToLine,ExternalLink,HardDrive,RefreshCw,Check,Download,Upload,CloudOff,Loader2} from 'lucide-react'
import {Modal,Swatches} from './ui'
import type {Space} from './model'
import {accentShade} from './studioModel'

const startTabs=[['map','الخريطة'],['today','يومي'],['notes','الملاحظات'],['calendar','التقويم']] as const
export function startPage(){
  const stored=localStorage.getItem('nasaq-open-at')
  return startTabs.find(([id])=>stored===id)?.[0]||'map'
}

type Theme='light'|'dark'|'system'
type Section='view'|'data'|'update'
export function useAppearance(){
  const [theme,set]=useState<Theme>(()=>localStorage.getItem('nasaq-theme') as Theme||'light')
  const [dark,prefer]=useState(()=>matchMedia('(prefers-color-scheme:dark)').matches)
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme:dark)')
    const change=()=>prefer(media.matches)
    media.addEventListener('change',change)
    return ()=>media.removeEventListener('change',change)
  },[])
  const active=theme==='system'?(dark?'dark':'light'):theme
  function choose(t:Theme){localStorage.setItem('nasaq-theme',t);set(t)}
  return {theme,active,choose}
}
const updates=window.nasaq?.updates
const statuses={
  idle:'فحص إصدارات GitHub',checking:'جارٍ البحث عن إصدار جديد…',latest:'أنت تستخدم أحدث إصدار',
  available:'متاح للتنزيل',downloading:'جارٍ تنزيل التحديث…',ready:'تم التحقق من ملف التحديث',installing:'جارٍ فتح المثبّت…',error:'تعذّر الاتصال أو التحقق من التحديث'
}
export function useUpdates(){
  const [state,emit]=useState<ReleaseState>({phase:'idle',current:'',checked:0})
  const [automatic,set]=useState(()=>localStorage.getItem('nasaq-check')!=='off')
  const check=()=>updates?.action('check').catch(()=>emit(s=>({...s,phase:'error'})))
  useEffect(()=>{
    if(!updates)return
    const detach=updates.listen(emit)
    void updates.action('status').then(emit).catch(()=>{})
    return detach
  },[])
  useEffect(()=>{
    if(!automatic||!updates)return
    const first=window.setTimeout(check,6500)
    const again=window.setInterval(check,6*60*60*1000)
    return ()=>{window.clearTimeout(first);window.clearInterval(again)}
  },[automatic])
  return {state,automatic,check,setAutomatic:(v:boolean)=>{localStorage.setItem('nasaq-check',v?'on':'off');set(v)}}
}
type Props={
  initial:Section,appearance:ReturnType<typeof useAppearance>,release:ReturnType<typeof useUpdates>,
  space:Space,apply:(patch:Partial<Space>)=>void,close:()=>void,quit:()=>void,backup:()=>void,restore:()=>void,beforeInstall:()=>Promise<void>
}
function Switch({checked,change,children}:{checked:boolean,change:(b:boolean)=>void,children:ReactNode}){
  return <label className="pref-row"><span>{children}</span><input type="checkbox" checked={checked} onChange={e=>change(e.target.checked)} role="switch"/></label>
}
export function Preferences({initial,appearance,release,space,apply,close,quit,backup,restore,beforeInstall}:Props){
  const [section,select]=useState<Section>(initial)
  const [home,changeHome]=useState(startPage)
  const [autoHistory,setHistory]=useState(()=>localStorage.getItem('nasaq-auto-history')!=='off')
  const {state:s,automatic,setAutomatic}=release
  const [err,problem]=useState(false)
  const busy=['checking','installing','downloading'].includes(s.phase)
  const known=s.version&&['downloading','ready','installing','available'].includes(s.phase)
  const menu=[['view','المظهر',Palette],['data','البيانات',HardDrive],['update','التحديثات',RefreshCw]] as const
  const themes=[['light','فاتح',Sun],['dark','داكن',Moon],['system','حسب الجهاز',Monitor]] as const
  return <Modal title="الإعدادات" close={close} wide>
    <div className="prefs-menu">{menu.map(([id,label,Icon])=>id!=='update'||updates?<button type="button" key={id} aria-pressed={section===id} onClick={()=>select(id)}><Icon/>{label}</button>:null)}</div>
    <div className="fields prefs-body">
    {section==='view'&&<>
      <fieldset><legend>نمط العرض</legend><div className="theme-list">
        {themes.map(([key,label,Icon])=><button key={key} type="button" className={'choose-theme '+key} aria-pressed={appearance.theme===key} onClick={()=>appearance.choose(key)}>
          <div className="mini-window"><i/><i/><i/><em/></div><span><Icon/>{label}{appearance.theme===key&&<Check/>}</span>
        </button>)}
      </div></fieldset>
      <fieldset><legend>لون التطبيق</legend><Swatches value={space.accent} colors={['#6356e6','#2d71ce','#18785b','#b94060','#a45a22','#374154']} change={accent=>apply({accent})}/>
        {accentShade(space.accent)!==space.accent&&<p>تظهر الأزرار بدرجة أغمق من اللون المختار لسهولة القراءة.</p>}
      </fieldset>
      <fieldset><legend>عند بدء التشغيل</legend><div className="ns-filters">
        {startTabs.map(([key,label])=><button key={key} aria-pressed={home===key} onClick={()=>{
          changeHome(key);localStorage.setItem('nasaq-open-at',key)
        }}>{label}</button>)}
      </div></fieldset>
      {window.nasaq&&<div><Switch checked={space.tray} change={tray=>apply({tray})}>إبقاء نسق في الخلفية عند إغلاق النافذة</Switch>
      <p>يعمل المنبّه أثناء تشغيل نسق والجهاز مستيقظ. إنهاء التطبيق يوقف الرنين.</p></div>}
    </>}
    {section==='data'&&<>
      <div className="prefs-intro"><HardDrive/><div><h3>{window.nasaq?.preview?'مساحة التجربة':'مساحتي الشخصية'}</h3>
        <p>{window.nasaq?.preview?'بيانات محلية منفصلة عن نسختك الأساسية. التحديثات التلقائية معطّلة هنا.':'الخرائط والمواعيد والصور محفوظة على جهازك.'}</p></div></div>
      <div className="data-totals">
        {[[space.boards.filter(b=>!b.removed).length,'الخرائط'],[space.boards.filter(b=>!b.removed).flatMap(b=>b.nodes).filter(n=>!n.data.removed&&n.data.kind==='note').length,'الملاحظات'],[space.calendar.events.length,'المواعيد'],[space.alarms.length,'المنبّهات']].map(([n,t])=><span key={t}><b>{n}</b>{t}</span>)}
      </div>
      <div><Switch checked={autoHistory} change={value=>{setHistory(value);localStorage.setItem('nasaq-auto-history',value?'on':'off')}}>حفظ نسخ تلقائية عند التعديل في المحرّر</Switch>
        <p>حتى 12 نسخة للملاحظة حسب المساحة. يمكنك مسحها من سجلّ الملاحظة. إيقاف الخيار لا يمسح النسخ السابقة.</p></div>
      <div><h3>النسخ الاحتياطي</h3><p>تضم النسخة الخرائط والملاحظات والصور والمواعيد والمنبّهات ومحتويات السلة، دون سجلّ الملاحظات. احفظ الملف في مكان خاص لأنه غير مشفّر.</p></div>
      <div className="modal-actions"><button className="primary" onClick={backup}><Download/>تصدير نسخة</button><button className="secondary" onClick={restore}><Upload/>استيراد ملف</button></div>
    </>}
    {section==='update'&&updates&&<>
      <div className="prefs-intro"><img src="./brand.svg" alt=""/><div><h3>نَسَق <bdi dir="ltr">v{s.current}</bdi></h3><p>نسخة ويندوز · 64 بت</p></div></div>
      <div className="release-box">
        <h3>{s.phase==='error'?<CloudOff/>:busy?<Loader2 className="spinner"/>:<ShieldCheck/>}{statuses[s.phase]} {known&&<bdi dir="ltr">v{s.version}</bdi>}</h3>
        {known&&s.notes&&<ul>{s.notes.map(n=><li key={n}>{n}</li>)}</ul>}
        {s.phase==='downloading'&&<progress value={s.progress} max="100"/>}
        {s.phase==='ready'&&<p>هنحفظ شغلك ونقفل نسق لتشغيل المثبّت. بعد التحديث افتح النسخة المثبّتة من قائمة ابدأ.</p>}
        {s.phase==='error'&&<p>راجع اتصال الإنترنت، أو افتح صفحة الإصدارات. لن يُثبَّت أي ملف قبل التحقق منه.</p>}
        {err&&<p className="danger">تعذّر حفظ التغييرات أو تشغيل المثبّت. جرّب مرة أخرى.</p>}
        <div className="modal-actions">
          {s.phase==='available'?<button className="primary" onClick={()=>void updates.action('download')}><ArrowDownToLine/>تنزيل التحديث ({Math.ceil((s.size||0)/1048576)} MB)</button>:
          s.phase==='ready'?<button className="primary" onClick={async()=>{try{problem(false);await beforeInstall();await updates.action('install')}catch{problem(true)}}}>حفظ وتثبيت التحديث</button>:
          <button className="primary" disabled={busy} onClick={()=>release.check()}><RefreshCw/>{s.phase==='downloading'?s.progress+'%':'فحص التحديثات'}</button>}
          <button className="secondary" onClick={()=>void updates.action('releases')}>GitHub<ExternalLink/></button>
        </div>
      </div>
      <div><Switch checked={automatic} change={setAutomatic}>البحث تلقائيًا عن التحديثات</Switch>
      <p>يتصل نسق بـ GitHub عند الفتح وكل 6 ساعات للتحقق من رقم الإصدار. لن تُرفع ملاحظاتك أو تُنزَّل ملفات التثبيت دون طلبك.</p></div>
    </>}
    </div>
    {window.nasaq&&<div className="prefs-footer"><button className="secondary danger" onClick={quit}><Power/>إنهاء نسق</button><button className="secondary" onClick={close}>تم</button></div>}
  </Modal>
}
