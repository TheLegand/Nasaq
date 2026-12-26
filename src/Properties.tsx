import {useState} from 'react'
import {Trash2,ImagePlus} from 'lucide-react'
import {CardArt, SymbolIcon, symbols, ShapeArt, shapeNames} from './Tiles'
import {Modal,Swatches} from './ui'
import {shapes,palette,type Card,type Shape,type Wire} from './model'
import {imageData} from './images'

export function Shapes({value,change}:{value?:Shape,change:(shape:Shape)=>void}){
  return <div className="shape-grid">{shapes.map(shape=><button type="button" title={shapeNames[shape]} key={shape} className={shape===value?'active':''} onClick={()=>change(shape)}><ShapeArt shape={shape}/></button>)}</div>
}
export function Properties({initial,save,close}:{initial:Card,save:(c:Card)=>void,close:()=>void}){
  const [d,set]=useState(initial)
  const patch=(v:Partial<Card>)=>set(prev=>({...prev,...v}))
  const [err,error]=useState(false)
  const {kind}=d
  return <Modal title={kind==='note'?'خصائص البطاقة':kind==='text'&&!initial.title?'إضافة نص':'تعديل العنصر'} close={close}>
    <form className="fields" onSubmit={e=>{e.preventDefault();save(d);close()}}>
      {kind==='photo'?<>
        <label className="change-photo"><img src={d.cover} alt=""/><span><ImagePlus/> استبدال الصورة</span><input type="file" accept="image/*" onChange={async e=>{
          const file=e.target.files?.[0];if(file)try{patch({cover:await imageData(file)});error(false)}catch{error(true)}
        }}/></label>
        {err&&<span className="danger">تعذّر فتح الصورة</span>}
        <label className="line"><input type="checkbox" checked={!!d.frame} onChange={e=>patch({frame:e.target.checked})}/>إطار صورة فورية</label>
      </>:kind==='note'?<fieldset><legend>رمز البطاقة</legend><div className="symbols">{symbols.map(s=><button type="button" key={s} className={(d.icon||'')===s?'active':''} onClick={()=>patch({icon:s})}><SymbolIcon name={s}/></button>)}</div></fieldset>:
      <div className="property-preview"><CardArt data={d}/></div>}
      {kind==='shape'&&<Shapes value={d.shape} change={shape=>patch({shape})}/>}
      {!['drawing','plane'].includes(kind)&&<label>{kind==='photo'?'وصف الصورة':'النص'}<input type="text" autoFocus value={d.title} placeholder="اكتب هنا" onChange={e=>patch({title:e.target.value})} /></label>}
      {(kind==='shape'||kind==='note'||kind==='photo')&&<fieldset><legend>لون الخلفية</legend><Swatches value={d.color} colors={palette} change={color=>patch({color})}/></fieldset>}
      {kind!=='photo'&&<fieldset><legend>{kind==='note'?'لون الرمز':'لون الخط'}</legend><Swatches value={d.ink||'#6758db'} change={ink=>patch({ink})}/></fieldset>}
      {['shape','drawing'].includes(kind)&&<label className="line">سُمك الخط<input type="range" min={kind==='drawing'?1:0} max="16" value={d.stroke??2} onChange={e=>patch({stroke:+e.target.value})}/>{d.stroke??2}</label>}
      {['shape','text','note'].includes(kind)&&<label className="line">حجم النص<input type="range" min="11" max={kind==='note'?32:94} value={d.size||(kind==='note'?16:20)} onChange={e=>patch({size:+e.target.value})}/>{d.size||(kind==='note'?16:20)}</label>}
      <label className="line">تدوير<input type="range" min="-180" max="180" value={d.rotate||0} onChange={e=>patch({rotate:+e.target.value})}/>{d.rotate||0}°</label>
      <div className="modal-actions"><button type="submit" disabled={kind==='text'&&!d.title.trim()} className="primary">{kind==='text'&&!initial.title?'إضافة النص':'حفظ التعديلات'}</button><button type="button" className="secondary" onClick={close}>إلغاء</button></div>
    </form>
  </Modal>
}
export function EdgePropsDialog({edge,save,close,remove}:{edge:Wire,save:(data:Wire['data'])=>void,close:()=>void,remove:()=>void}){
  const [data,set]=useState(edge.data||{color:'#8f87e4'})
  return <Modal title="تعديل الوصلة" close={close}><form className="fields" onSubmit={e=>{e.preventDefault();save(data);close()}}>
    <svg className="wire-preview" viewBox="0 0 340 74" aria-hidden="true">
      <path d={data.line==='line'?'M24 19L316 55':data.line==='smooth'?'M24 19H156Q170 19 170 33V41Q170 55 184 55H316':'M24 19C192 19 148 55 316 55'} stroke={data.color} fill="none" strokeWidth="3" strokeDasharray={data.dashed?'7 6':undefined}/>
      <circle cx="24" cy="19" r="5" fill={data.color}/>
      {data.arrow?<path d="M303 48L318 55L303 62L306 55Z" fill={data.color}/>:<circle cx="316" cy="55" r="5" fill={data.color}/>}
      {data.text&&<text x="170" y="37" dominantBaseline="middle" textAnchor="middle" fontSize="14" stroke="var(--canvas)" strokeWidth="7" fill="var(--ink)" paintOrder="stroke">{data.text}</text>}
    </svg>
    <label>عنوان الوصلة<input type="text" value={data.text||''} onChange={e=>set({...data,text:e.target.value})} maxLength={60}/></label>
    <fieldset><legend>اللون</legend><Swatches value={data.color} change={color=>set({...data,color})}/></fieldset>
    <label>شكل الخط<select value={data.line||'curve'} onChange={e=>set({...data,line:e.target.value as typeof data.line})}>
      <option value="curve">منحني</option><option value="line">مستقيم</option><option value="smooth">بزوايا</option></select></label>
    <div className="wire-options">
      <label className="line"><input type="checkbox" checked={!!data.dashed} onChange={e=>set({...data,dashed:e.target.checked})}/>خط متقطّع</label>
      <label className="line"><input type="checkbox" checked={!!data.arrow} onChange={e=>set({...data,arrow:e.target.checked})}/>سهم في النهاية</label>
    </div>
    <div className="modal-actions"><button className="primary" type="submit">حفظ التعديلات</button><button type="button" className="secondary danger" onClick={()=>{remove();close()}}><Trash2/> حذف الوصلة</button></div>
  </form></Modal>
}
