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
  const plan=useMemo(()=>arrange(board,pattern,onlySelected,spacious),[board,pattern,onlySelected,spacious])
  const current=plan.linked?pattern:'grid'
  return <Modal title="ترتيب الخريطة" close={close} wide>
    <div className="ns-arrange">
      <div className="ns-arrange-view">
        <div className="ns-filters">
          <button aria-pressed={before} onClick={()=>compare(true)}>قبل</button>
          <button aria-pressed={!before} onClick={()=>compare(false)}>بعد الترتيب</button>
        </div>
        <BoardSketch board={before?board:plan.board}/>
      </div>
      <div className="ns-arrange-actions">
        <div>
          <button aria-pressed={current==='branches'} disabled={!plan.linked} onClick={()=>{choose('branches');compare(false)}}>
            <Network/><span>حسب الروابط<small>{plan.linked?'وزّع البطاقات حول الفكرة الرئيسية':'اربط ملاحظتين لفتح هذا النمط'}</small></span></button>
          <button aria-pressed={current==='grid'} onClick={()=>{choose('grid');compare(false)}}>
            <Columns3/><span>شبكة<small>صفوف مرتّبة من اليمين لليسار</small></span></button>
        </div>
        <label><input type="checkbox" checked={spacious} onChange={e=>{spread(e.target.checked);compare(false)}}/>مسافات أوسع</label>
        {selected>=2&&<label><input type="checkbox" checked={onlySelected} onChange={e=>{restrict(e.target.checked);compare(false)}}/>التحديد فقط ({selected})</label>}
        <p><LockKeyhole/>{plan.count<2?'أضف بطاقتين غير مثبّتتين على الأقل.':'تتحرّك الملاحظات والصور فقط. تبقى العناصر المثبّتة والرسومات في أماكنها.'}</p>
      </div>
      <footer>
        <span>يمكن التراجع بخطوة واحدة <kbd dir="ltr">Ctrl Z</kbd></span>
        <button className="secondary" onClick={close}>إلغاء</button>
        <button className="primary" disabled={plan.count<2} onClick={()=>apply(plan.board)}><Check/>تطبيق الترتيب</button>
      </footer>
    </div>
  </Modal>
}
