import {t as tr,language,dir} from './i18n'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './style.css'
import './editor.css'
import App from './App'
import {load} from './storage'
import {fresh} from './model'
import {previewWorkspace} from './preview'
import './premium.css'
import './night.css'
import './studio.css'

document.documentElement.lang=language
document.documentElement.dir=dir
document.title=window.nasaq?.preview?tr('نَسَق · نسخة تجريبية منفصلة','Nasaq · Preview'):tr('نَسَق — Nasaq','Nasaq')
window.nasaq?.setLanguage(language)
const root=createRoot(document.getElementById('root')!)
load().then(data=>root.render(<App pristine={!data} initial={data||(window.nasaq?.preview?previewWorkspace():fresh())}/>)).catch(error=>{
  console.error(error)
  root.render(<div className="load-error">{tr("تعذّر الوصول إلى البيانات المحلية.","Could not access local data.")} <button className="primary" onClick={()=>location.reload()}>{tr("إعادة المحاولة","Retry")}</button></div>)
})
