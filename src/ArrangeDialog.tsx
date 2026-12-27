import {t,dir} from './i18n.ts'
import {useMemo,useState} from 'react'
import {Check,Columns3,LockKeyhole,Network} from 'lucide-react'
import {BoardSketch} from './BoardSketch'
import {arrange,canMove,type Pattern} from './arrange'
import {Modal} from './ui'
import type {Board} from './model'
import './arrange.css'

export function ArrangeDialog({board,close,apply}:{board:Board,close:()=>void,apply:(b:Board)=>void}){
  const [pattern,choose]=useState<Pattern>('branches')
  const selected=board.nodes.filter(n=>n.selected&&canMove(n)).length
  const [onlySelected,restrict]=useState(selected>=2)
  const [spacious,spread]=useState(false)
  const [before,compare]=useState(false)
  const plan=useMemo(()=>arrange(board,pattern,onlySelected,spacious,dir),[board,pattern,onlySelected,spacious])
  const current=plan.linked?pattern:'grid'
  return <Modal title={t('ترتيب الخريطة','Arrange map')} close={close} wide>
    <div className="ns-arrange">
      <div className="ns-arrange-view">
        <div className="ns-filters">
          <button aria-pressed={before} onClick={()=>compare(true)}>{t('قبل','Before')}</button>
          <button aria-pressed={!before} onClick={()=>compare(false)}>{t('بعد الترتيب','After')}</button>
        </div>
        <BoardSketch board={before?board:plan.board}/>
      </div>
      <div className="ns-arrange-actions">
        <div>
          <button aria-pressed={current==='branches'} disabled={!plan.linked} onClick={()=>{choose('branches');compare(false)}}>
            <Network/><span>{t('حسب الروابط','By connections')}<small>{plan.linked?t('وزّع البطاقات حول الفكرة الرئيسية','Group cards around the central idea'):t('اربط ملاحظتين لفتح هذا النمط','Connect two notes to use this layout')}</small></span></button>
          <button aria-pressed={current==='grid'} onClick={()=>{choose('grid');compare(false)}}>
            <Columns3/><span>{t('شبكة','Grid')}<small>{t('صفوف مرتّبة من اليمين لليسار','Rows from left to right')}</small></span></button>
        </div>
        <label><input type="checkbox" checked={spacious} onChange={e=>{spread(e.target.checked);compare(false)}}/>{t('مسافات أوسع','Extra spacing')}</label>
        {selected>=2&&<label><input type="checkbox" checked={onlySelected} onChange={e=>{restrict(e.target.checked);compare(false)}}/>{t('التحديد فقط','Selected only')} ({selected})</label>}
        <p><LockKeyhole/>{plan.count<2?t('أضف بطاقتين غير مثبّتتين على الأقل.','Add at least two unlocked cards.'):t('تتحرّك الملاحظات والصور فقط. تبقى العناصر المثبّتة والرسومات في أماكنها.','Only notes and photos move. Locked items and drawings stay in place.')}</p>
      </div>
      <footer>
        <span>{t('يمكن التراجع بخطوة واحدة','Undo with')} <kbd dir="ltr">Ctrl Z</kbd></span>
        <button className="secondary" onClick={close}>{t('إلغاء','Cancel')}</button>
        <button className="primary" disabled={plan.count<2} onClick={()=>apply(plan.board)}><Check/>{t('تطبيق الترتيب','Apply layout')}</button>
      </footer>
    </div>
  </Modal>
}
