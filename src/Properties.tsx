import {t} from './i18n.ts'
import {useState} from 'react'
import {Trash2,ImagePlus} from 'lucide-react'
import {CardArt, SymbolIcon, symbols, ShapeArt, shapeNames} from './Tiles'
import {Modal,Swatches} from './ui'
import {shapes,palette,type Card,type Shape,type Wire} from './model'
import {imageData} from './images'

const symbolNames:Record<string,string>={
  '':t('بدون رمز','No icon'),japan:t('علم اليابان','Flag of Japan'),pin:t('موقع','Location'),
  wallet:t('محفظة','Wallet'),check:t('قائمة مهام','Checklist'),bowl:t('طعام','Food'),
  idea:t('فكرة','Idea'),flower:t('زهرة','Flower'),heart:t('قلب','Heart'),book:t('كتاب','Book'),
  plane:t('طائرة','Plane'),case:t('حقيبة عمل','Briefcase'),music:t('موسيقى','Music'),star:t('نجمة','Star')
}

export function Shapes({value,change}:{value?:Shape,change:(shape:Shape)=>void}){
  return <div className="shape-grid">{shapes.map(shape=><button type="button" title={shapeNames[shape]} key={shape} className={shape===value?'active':''} onClick={()=>change(shape)}><ShapeArt shape={shape}/></button>)}</div>
}
export function Properties({initial,save,close}:{initial:Card,save:(c:Card)=>void,close:()=>void}){
  const [d,set]=useState(initial)
  const patch=(v:Partial<Card>)=>set(prev=>({...prev,...v}))
  const [err,error]=useState(false)
  const {kind}=d
  return <Modal title={kind==='note'?t('خصائص البطاقة','Card properties'):kind==='text'&&!initial.title?t('إضافة نص','Add text'):t('تعديل العنصر','Edit item')} close={close}>
    <form className="fields" onSubmit={e=>{e.preventDefault();save(d);close()}}>
      {kind==='photo'?<>
        <label className="change-photo"><img src={d.cover} alt=""/><span><ImagePlus/> {t('استبدال الصورة','Replace image')}</span><input type="file" accept="image/*" onChange={async e=>{
          const file=e.target.files?.[0];if(file)try{patch({cover:await imageData(file)});error(false)}catch{error(true)}
        }}/></label>
        {err&&<span className="danger">{t('تعذّر فتح الصورة','Could not open image')}</span>}
        <label className="line"><input type="checkbox" checked={!!d.frame} onChange={e=>patch({frame:e.target.checked})}/>{t('إطار صورة فورية','Instant photo frame')}</label>
      </>:kind==='note'?<fieldset><legend>{t('رمز البطاقة','Card icon')}</legend><div className="symbols">{symbols.map(s=><button type="button" key={s} title={symbolNames[s]} aria-label={symbolNames[s]} aria-pressed={(d.icon||'')===s} className={(d.icon||'')===s?'active':''} onClick={()=>patch({icon:s})}><SymbolIcon name={s}/></button>)}</div></fieldset>:
      <div className="property-preview"><CardArt data={d}/></div>}
      {kind==='shape'&&<Shapes value={d.shape} change={shape=>patch({shape})}/>}
      {!['drawing','plane'].includes(kind)&&<label>{kind==='photo'?t('وصف الصورة','Image caption'):t('النص','Text')}<input dir="auto" type="text" autoFocus value={d.title} placeholder={t('اكتب هنا','Type here')} onChange={e=>patch({title:e.target.value})} /></label>}
      {(kind==='shape'||kind==='note'||kind==='photo')&&<fieldset><legend>{t('لون الخلفية','Background color')}</legend><Swatches value={d.color} colors={palette} change={color=>patch({color})}/></fieldset>}
      {kind!=='photo'&&<fieldset><legend>{kind==='note'?t('لون الرمز','Icon color'):t('لون الخط',kind==='text'?'Text color':'Stroke color')}</legend><Swatches value={d.ink||'#6758db'} change={ink=>patch({ink})}/></fieldset>}
      {['shape','drawing'].includes(kind)&&<label className="line">{t('سُمك الخط','Stroke width')}<input type="range" min={kind==='drawing'?1:0} max="16" value={d.stroke??2} onChange={e=>patch({stroke:+e.target.value})}/>{d.stroke??2}</label>}
      {['shape','text','note'].includes(kind)&&<label className="line">{t('حجم النص','Text size')}<input type="range" min="11" max={kind==='note'?32:94} value={d.size||(kind==='note'?16:20)} onChange={e=>patch({size:+e.target.value})}/>{d.size||(kind==='note'?16:20)}</label>}
      <label className="line">{t('تدوير','Rotation')}<input type="range" min="-180" max="180" value={d.rotate||0} onChange={e=>patch({rotate:+e.target.value})}/>{d.rotate||0}°</label>
      <div className="modal-actions"><button type="submit" disabled={kind==='text'&&!d.title.trim()} className="primary">{kind==='text'&&!initial.title?t('إضافة النص','Add text'):t('حفظ التعديلات','Save changes')}</button><button type="button" className="secondary" onClick={close}>{t('إلغاء','Cancel')}</button></div>
    </form>
  </Modal>
}
export function EdgePropsDialog({edge,save,close,remove}:{edge:Wire,save:(data:Wire['data'])=>void,close:()=>void,remove:()=>void}){
  const [data,set]=useState(edge.data||{color:'#8f87e4'})
  return <Modal title={t('تعديل الوصلة','Edit connection')} close={close}><form className="fields" onSubmit={e=>{e.preventDefault();save(data);close()}}>
    <svg className="wire-preview" viewBox="0 0 340 74" aria-hidden="true">
      <path d={data.line==='line'?'M24 19L316 55':data.line==='smooth'?'M24 19H156Q170 19 170 33V41Q170 55 184 55H316':'M24 19C192 19 148 55 316 55'} stroke={data.color} fill="none" strokeWidth="3" strokeDasharray={data.dashed?'7 6':undefined}/>
      <circle cx="24" cy="19" r="5" fill={data.color}/>
      {data.arrow?<path d="M303 48L318 55L303 62L306 55Z" fill={data.color}/>:<circle cx="316" cy="55" r="5" fill={data.color}/>}
      {data.text&&<text x="170" y="37" dominantBaseline="middle" textAnchor="middle" fontSize="14" stroke="var(--canvas)" strokeWidth="7" fill="var(--ink)" paintOrder="stroke">{data.text}</text>}
    </svg>
    <label>{t('عنوان الوصلة','Connection label')}<input dir="auto" type="text" value={data.text||''} onChange={e=>set({...data,text:e.target.value})} maxLength={60}/></label>
    <fieldset><legend>{t('اللون','Color')}</legend><Swatches value={data.color} change={color=>set({...data,color})}/></fieldset>
    <label>{t('شكل الخط','Line style')}<select value={data.line||'curve'} onChange={e=>set({...data,line:e.target.value as typeof data.line})}>
      <option value="curve">{t('منحني','Curved')}</option><option value="line">{t('مستقيم','Straight')}</option><option value="smooth">{t('بزوايا','Elbow')}</option></select></label>
    <div className="wire-options">
      <label className="line"><input type="checkbox" checked={!!data.dashed} onChange={e=>set({...data,dashed:e.target.checked})}/>{t('خط متقطّع','Dashed line')}</label>
      <label className="line"><input type="checkbox" checked={!!data.arrow} onChange={e=>set({...data,arrow:e.target.checked})}/>{t('سهم في النهاية','Arrow at end')}</label>
    </div>
    <div className="modal-actions"><button className="primary" type="submit">{t('حفظ التعديلات','Save changes')}</button><button type="button" className="secondary danger" onClick={()=>{remove();close()}}><Trash2/> {t('حذف الوصلة','Delete connection')}</button></div>
  </form></Modal>
}
