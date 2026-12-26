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
import './premium.css'
import './night.css'

const root=createRoot(document.getElementById('root')!)
load().then(data=>root.render(<App initial={data||fresh()}/>)).catch(error=>{
  console.error(error)
  root.render(<div className="load-error">تعذّر الوصول إلى البيانات المحلية. <button className="primary" onClick={()=>location.reload()}>إعادة المحاولة</button></div>)
})
