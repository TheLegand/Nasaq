import {t as tr,language,type Language} from './i18n'
import {Languages} from 'lucide-react'
import {useState,useEffect,useRef,type ReactNode} from 'react'
import {Sun,Moon,Monitor,Palette,Power,ShieldCheck,ArrowDownToLine,ExternalLink,HardDrive,RefreshCw,Check,Download,Upload,CloudOff,Loader2} from 'lucide-react'
import {Modal,Swatches} from './ui'
import type {Space} from './model'
import {accentShade} from './studioModel'

const startTabs=[['map',tr("الخريطة","Map")],['today',tr("يومي","Today")],['notes',tr("الملاحظات","Notes")],['calendar',tr("التقويم","Calendar")]] as const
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
  idle:tr("فحص إصدارات GitHub","Check GitHub releases"),checking:tr("جارٍ البحث عن إصدار جديد…","Checking for updates…"),latest:tr("أنت تستخدم أحدث إصدار","You’re up to date"),
  available:tr("متاح للتنزيل","Available to download"),downloading:tr("جارٍ تنزيل التحديث…","Downloading update…"),ready:tr("تم التحقق من ملف التحديث","Update verified"),installing:tr("جارٍ فتح المثبّت…","Opening installer…"),error:tr("تعذّر الاتصال أو التحقق من التحديث","Could not connect or verify the update")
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
  setLanguage:(next:Language)=>Promise<void>
  initial:Section,appearance:ReturnType<typeof useAppearance>,release:ReturnType<typeof useUpdates>,
  space:Space,apply:(patch:Partial<Space>)=>void,close:()=>void,quit:()=>void,backup:()=>void,restore:()=>void,beforeInstall:()=>Promise<void>
}
function Switch({checked,change,children,disabled=false}:{checked:boolean,change:(b:boolean)=>void,children:ReactNode,disabled?:boolean}){
  return <label className="pref-row"><span>{children}</span><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>change(e.target.checked)} role="switch"/></label>
}
const startup = window.nasaq?.startup
function WindowsStartup(){
  const [enabled,setEnabled]=useState<boolean>()
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  const request=useRef(0)
  async function sync(next?:boolean){
    if(!startup)return
    const id=++request.current
    setBusy(true)
    try{
      const actual=await (next===undefined ? startup.get() : startup.set(next))
      if(id!==request.current)return
      setEnabled(actual)
      setFailed(next!==undefined && next!==actual)
    }catch{
      if(id===request.current)setFailed(true)
    }finally{
      if(id===request.current)setBusy(false)
    }
  }
  useEffect(()=>{
    const refresh=()=>void sync()
    refresh()
    window.addEventListener('focus',refresh)
    return ()=>{request.current++;window.removeEventListener('focus',refresh)}
  },[])
  return <div>
    <Switch checked={enabled??false} disabled={busy||enabled===undefined} change={sync}>
      {tr("تشغيل نَسَق عند تسجيل الدخول إلى ويندوز","Start Nasaq with Windows")}
    </Switch>
    {failed ? <p role="alert">{tr("تعذّر تأكيد إعداد بدء التشغيل في ويندوز.","Couldn’t verify the Windows startup setting.")}{' '}
      <button className="retry-startup" type="button" disabled={busy} onClick={()=>void sync()}>{tr('إعادة المحاولة','Retry')}</button></p>
      : <p>{tr("تفتح صفحة البداية تلقائيًا عند دخولك إلى حسابك على هذا الجهاز.","Open your start page automatically when you sign in on this PC.")}</p>}
  </div>
}
export function Preferences({initial,appearance,release,space,apply,close,quit,backup,restore,beforeInstall,setLanguage}:Props){
  const [switching,switchState]=useState<'busy'|'failed'>()
  const [section,select]=useState<Section>(initial)
  const [home,changeHome]=useState(startPage)
  const [autoHistory,setHistory]=useState(()=>localStorage.getItem('nasaq-auto-history')!=='off')
  const {state:s,automatic,setAutomatic}=release
  const [err,problem]=useState(false)
  const busy=['checking','installing','downloading'].includes(s.phase)
  const known=s.version&&['downloading','ready','installing','available'].includes(s.phase)
  const menu=[['view',tr("المظهر","Appearance"),Palette],['data',tr("البيانات","Data"),HardDrive],['update',tr("التحديثات","Updates"),RefreshCw]] as const
  const themes=[['light',tr("فاتح","Light"),Sun],['dark',tr("داكن","Dark"),Moon],['system',tr("حسب الجهاز","System"),Monitor]] as const
  return <Modal title={tr("الإعدادات","Settings")} close={close} wide>
    <div className="prefs-menu">{menu.map(([id,label,Icon])=>id!=='update'||updates?<button type="button" key={id} aria-pressed={section===id} onClick={()=>select(id)}><Icon/>{label}</button>:null)}</div>
    <div className="fields prefs-body">
    {section==='view'&&<>
      <div className="language-row">
        <div><h3><Languages size={18}/>{tr('لغة الواجهة','Language')}</h3>
          <p>{tr('تُحفظ التغييرات ثم تُفتح الواجهة باللغة المختارة.','Your work is saved before the interface reloads.')}</p></div>
        <div role="group" aria-label={tr('لغة الواجهة','Language')} className="ns-filters" dir="ltr">
          {(['ar','en'] as const).map(key=><button key={key} type="button" lang={key} dir={key==='ar'?'rtl':'ltr'}
            aria-pressed={language===key} disabled={switching==='busy'||s.phase==='installing'}
            onClick={async()=>{
              if(language===key)return
              switchState('busy')
              try{await setLanguage(key)}catch{switchState('failed')}
            }}>{key==='ar'?'العربية':'English'}</button>)}
        </div>
      </div>
      {switching==='failed'&&<p role="alert" className="danger">{tr('تعذّر حفظ التغييرات. لم تتغيّر اللغة.','Could not save changes. Your language is unchanged.')}</p>}
      <fieldset><legend>{tr("نمط العرض","Theme")}</legend><div className="theme-list">
        {themes.map(([key,label,Icon])=><button key={key} type="button" className={'choose-theme '+key} aria-pressed={appearance.theme===key} onClick={()=>appearance.choose(key)}>
          <div className="mini-window"><i/><i/><i/><em/></div><span><Icon/>{label}{appearance.theme===key&&<Check/>}</span>
        </button>)}
      </div></fieldset>
      <fieldset><legend>{tr("لون التطبيق","Accent color")}</legend><Swatches value={space.accent} colors={['#6356e6','#2d71ce','#18785b','#b94060','#a45a22','#374154']} change={accent=>apply({accent})}/>
        {accentShade(space.accent)!==space.accent&&<p>{tr("تظهر الأزرار بدرجة أغمق من اللون المختار لسهولة القراءة.","Buttons use a darker shade for better contrast.")}</p>}
      </fieldset>
      <fieldset><legend>{tr("صفحة البداية","Start page")}</legend><div className="ns-filters">
        {startTabs.map(([key,label])=><button key={key} aria-pressed={home===key} onClick={()=>{
          changeHome(key);localStorage.setItem('nasaq-open-at',key)
        }}>{label}</button>)}
      </div></fieldset>
      {startup&&<WindowsStartup/>}
      {window.nasaq&&<div><Switch checked={space.tray} change={tray=>apply({tray})}>{tr("إبقاء نسق في الخلفية عند إغلاق النافذة","Keep Nasaq in the background when the window closes")}</Switch>
      <p>{tr("يعمل المنبّه أثناء تشغيل نسق والجهاز مستيقظ. إنهاء التطبيق يوقف الرنين.","Alarms work while Nasaq is running and your device is awake. Quitting stops alarms.")}</p></div>}
    </>}
    {section==='data'&&<>
      <div className="prefs-intro"><HardDrive/><div><h3>{window.nasaq?.preview?tr("مساحة التجربة","Preview workspace"):tr("مساحتي الشخصية","My workspace")}</h3>
        <p>{window.nasaq?.preview?tr("بيانات محلية منفصلة عن نسختك الأساسية. التحديثات التلقائية معطّلة هنا.","Preview data is separate from your main workspace. Automatic updates are disabled."):tr("الخرائط والمواعيد والصور محفوظة على جهازك.","Maps, events and photos are stored on this device.")}</p></div></div>
      <div className="data-totals">
        {[[space.boards.filter(b=>!b.removed).length,tr("الخرائط","Maps")],[space.boards.filter(b=>!b.removed).flatMap(b=>b.nodes).filter(n=>!n.data.removed&&n.data.kind==='note').length,tr("الملاحظات","Notes")],[space.calendar.events.length,tr("المواعيد","Events")],[space.alarms.length,tr("المنبّهات","Alarms")]].map(([n,t])=><span key={t}><b>{n}</b>{t}</span>)}
      </div>
      <div><Switch checked={autoHistory} change={value=>{setHistory(value);localStorage.setItem('nasaq-auto-history',value?'on':'off')}}>{tr("حفظ نسخ تلقائية عند التعديل في المحرّر","Save versions automatically while editing")}</Switch>
        <p>{tr("حتى 12 نسخة للملاحظة حسب المساحة. يمكنك مسحها من سجلّ الملاحظة. إيقاف الخيار لا يمسح النسخ السابقة.","Up to 12 versions per note, subject to available space. Clear them in Note history. Turning this off keeps existing versions.")}</p></div>
      <div><h3>{tr("النسخ الاحتياطي","Backup")}</h3><p>{tr("تضم النسخة الخرائط والملاحظات والصور والمواعيد والمنبّهات ومحتويات السلة، دون سجلّ الملاحظات. احفظ الملف في مكان خاص لأنه غير مشفّر.","Backups include maps, notes, images, events, alarms and trash. Note history is excluded. Keep the file private because it is unencrypted.")}</p></div>
      <div className="modal-actions"><button className="primary" onClick={backup}><Download/>{tr("تصدير نسخة","Export backup")}</button><button className="secondary" onClick={restore}><Upload/>{tr("استيراد ملف","Import file")}</button></div>
    </>}
    {section==='update'&&updates&&<>
      <div className="prefs-intro"><img src="./brand.svg" alt=""/><div><h3>{tr("نَسَق","Nasaq")} <bdi dir="ltr">v{s.current}</bdi></h3><p>{tr("نسخة ويندوز · 64 بت","Windows · 64-bit")}</p></div></div>
      <div className="release-box">
        <h3>{s.phase==='error'?<CloudOff/>:busy?<Loader2 className="spinner"/>:<ShieldCheck/>}{statuses[s.phase]} {known&&<bdi dir="ltr">v{s.version}</bdi>}</h3>
        {known&&s.notes&&<ul>{s.notes.map(n=><li key={n}>{n}</li>)}</ul>}
        {s.phase==='downloading'&&<progress value={s.progress} max="100"/>}
        {s.phase==='ready'&&<p>{tr("هنحفظ شغلك ونقفل نسق لتشغيل المثبّت. بعد التحديث افتح النسخة المثبّتة من قائمة ابدأ.","Nasaq will save your work and close to run the installer. After updating, open Nasaq from the Start menu.")}</p>}
        {s.phase==='error'&&<p>{tr("راجع اتصال الإنترنت، أو افتح صفحة الإصدارات. لن يُثبَّت أي ملف قبل التحقق منه.","Check your connection or visit the releases page. The installer runs only after verification.")}</p>}
        {err&&<p className="danger">{tr("تعذّر حفظ التغييرات أو تشغيل المثبّت. جرّب مرة أخرى.","Could not save changes or start the installer. Try again.")}</p>}
        <div className="modal-actions">
          {s.phase==='available'?<button className="primary" onClick={()=>void updates.action('download')}><ArrowDownToLine/>{tr("تنزيل التحديث (","Download update (")}{Math.ceil((s.size||0)/1048576)} MB)</button>:
          s.phase==='ready'?<button className="primary" onClick={async()=>{try{problem(false);await beforeInstall();await updates.action('install')}catch{problem(true)}}}>{tr("حفظ وتثبيت التحديث","Save and install")}</button>:
          <button className="primary" disabled={busy} onClick={()=>release.check()}><RefreshCw/>{s.phase==='downloading'?s.progress+'%':tr("فحص التحديثات","Check for updates")}</button>}
          <button className="secondary" onClick={()=>void updates.action('releases')}>GitHub<ExternalLink/></button>
        </div>
      </div>
      <div><Switch checked={automatic} change={setAutomatic}>{tr("البحث تلقائيًا عن التحديثات","Automatically check for updates")}</Switch>
      <p>{tr("يتصل نسق بـ GitHub عند الفتح وكل 6 ساعات للتحقق من رقم الإصدار. لن تُرفع ملاحظاتك أو تُنزَّل ملفات التثبيت دون طلبك.","Nasaq checks GitHub on startup and every six hours. Your notes stay on your device. Installer downloads require your approval.")}</p></div>
    </>}
    </div>
    {window.nasaq&&<div className="prefs-footer"><button className="secondary danger" onClick={quit}><Power/>{tr("إنهاء نسق","Quit Nasaq")}</button><button className="secondary" onClick={close}>{tr("تم","Done")}</button></div>}
  </Modal>
}
